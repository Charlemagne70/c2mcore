"""Small Kingshot API facade backed by Jeabslist MCP and a local SQLite index."""

from __future__ import annotations

import json
import os
import re
import sqlite3
import threading
import time
from collections import deque
from datetime import datetime, timedelta, timezone
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Iterator
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, unquote, urlparse
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parent


def load_local_env() -> None:
    """Load a simple .env file for local runs without overriding real env vars."""
    env_file = ROOT / ".env"
    if not env_file.is_file():
        return
    try:
        content = env_file.read_text(encoding="utf-8")
    except OSError:
        # Production uses systemd's protected EnvironmentFile; the app user
        # deliberately cannot read the developer's private local .env.
        return
    for raw_line in content.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        name, value = name.strip(), value.strip()
        if value[:1] == value[-1:] and value.startswith(("'", '"')):
            value = value[1:-1]
        if name and name not in os.environ:
            os.environ[name] = value


load_local_env()
DB_PATH = Path(os.environ.get("C2MCORE_DB", ROOT / "data.sqlite3"))
MCP_URL = os.environ.get("JEABSLIST_MCP_URL", "https://jeabslist.com/api/v1/mcp")
MCP_KEY = os.environ.get("JEABSLIST_API_KEY", "")
PORT = int(os.environ.get("PORT", "8000"))
BIND = os.environ.get("BIND", "0.0.0.0")
_db_lock = threading.Lock()
_quota_lock = threading.Lock()
_upstream_calls: deque[float] = deque()
_rpc_id = 0
FTS_AVAILABLE = False
_sync_lock = threading.Lock()
SYNC_INTERVAL_SECONDS = 24 * 60 * 60
SYNC_DAILY_BUDGET = 700
SYNC_ENABLED = os.environ.get("C2MCORE_SYNC_ENABLED", "1") != "0"


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def db() -> Iterator[sqlite3.Connection]:
    connection = sqlite3.connect(DB_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def init_db() -> None:
    global FTS_AVAILABLE
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with db() as connection:
        connection.execute(
            """CREATE TABLE IF NOT EXISTS records (
                entity_type TEXT NOT NULL,
                entity_key TEXT NOT NULL,
                payload TEXT NOT NULL,
                search_text TEXT NOT NULL,
                fetched_at TEXT NOT NULL,
                PRIMARY KEY (entity_type, entity_key)
            )"""
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS records_fetched_at ON records(fetched_at)"
        )
        connection.execute(
            "CREATE TABLE IF NOT EXISTS daily_usage (day TEXT PRIMARY KEY, calls INTEGER NOT NULL)"
        )
        connection.execute(
            """CREATE TABLE IF NOT EXISTS sync_queue (
                entity_type TEXT NOT NULL, entity_key TEXT NOT NULL,
                tool TEXT NOT NULL, arguments TEXT NOT NULL,
                due_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
                attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT,
                updated_at TEXT NOT NULL, last_success_at TEXT,
                PRIMARY KEY(entity_type, entity_key, tool)
            )"""
        )
        connection.execute("CREATE INDEX IF NOT EXISTS sync_queue_due ON sync_queue(status, due_at)")
        try: connection.execute("ALTER TABLE sync_queue ADD COLUMN last_success_at TEXT")
        except sqlite3.OperationalError: pass
        # A process restart must not strand work claimed by the previous worker.
        connection.execute("UPDATE sync_queue SET status='pending', due_at=?, updated_at=? WHERE status='running'", (now(), now()))
        try:
            connection.execute(
                """CREATE VIRTUAL TABLE IF NOT EXISTS records_fts USING fts5(
                    entity_type UNINDEXED, entity_key UNINDEXED,
                    payload UNINDEXED, search_text,
                    tokenize='unicode61 remove_diacritics 2'
                )"""
            )
            fts_count = connection.execute("SELECT count(*) FROM records_fts").fetchone()[0]
            record_count = connection.execute("SELECT count(*) FROM records").fetchone()[0]
            if fts_count != record_count:
                connection.execute("DELETE FROM records_fts")
                connection.execute(
                    """INSERT INTO records_fts(entity_type, entity_key, payload, search_text)
                       SELECT entity_type, entity_key, payload, search_text FROM records"""
                )
            FTS_AVAILABLE = True
        except sqlite3.OperationalError:
            FTS_AVAILABLE = False


class RateLimited(RuntimeError):
    pass


def reserve_upstream_request() -> None:
    """Keep a buffer under the provider's 50/minute and 1,000/day test-key limits."""
    current = time.monotonic()
    day = datetime.now(timezone.utc).date().isoformat()
    with _quota_lock:
        while _upstream_calls and current - _upstream_calls[0] >= 60:
            _upstream_calls.popleft()
        if len(_upstream_calls) >= 45:
            raise RateLimited("temporary request limit reached; retry in a minute")
        with _db_lock, db() as connection:
            row = connection.execute(
                "SELECT calls FROM daily_usage WHERE day=?", (day,)
            ).fetchone()
            calls = 0 if row is None else int(row["calls"])
            if calls >= 900:
                raise RateLimited("daily data-source limit reached")
            connection.execute(
                "INSERT INTO daily_usage(day, calls) VALUES (?, 1) "
                "ON CONFLICT(day) DO UPDATE SET calls=calls+1",
                (day,),
            )
        _upstream_calls.append(current)


def enqueue_sync(entity_type: str, entity_key: str, tool: str, arguments: dict[str, object], immediate: bool = False) -> None:
    due_at = now() if immediate else (datetime.now(timezone.utc) + timedelta(seconds=SYNC_INTERVAL_SECONDS)).isoformat()
    with _db_lock, db() as connection:
        connection.execute(
            """INSERT INTO sync_queue(entity_type,entity_key,tool,arguments,due_at,status,updated_at)
               VALUES (?,?,?,?,?,'pending',?)
               ON CONFLICT(entity_type,entity_key,tool) DO NOTHING""",
            (entity_type, entity_key, tool, json.dumps(arguments), due_at, now()),
        )


def queue_kingdom_ranges(payload: object) -> None:
    if not isinstance(payload, dict): return
    jobs=[]
    for group in payload.get("groups", []):
        if not isinstance(group, dict): continue
        try: low, high = int(group["min_kingdom"]), int(group["max_kingdom"])
        except (KeyError, TypeError, ValueError): continue
        if low < 1 or high < low or high-low > 5000: continue
        for kid in range(low, high+1):
            args={"kid": kid, "include_member_ids": True}
            jobs.append(("kingdom",str(kid),"get_kingdom",json.dumps(args),now(),"pending",now()))
    with _db_lock, db() as connection:
        connection.executemany("""INSERT INTO sync_queue(entity_type,entity_key,tool,arguments,due_at,status,updated_at)
            VALUES(?,?,?,?,?,?,?) ON CONFLICT(entity_type,entity_key,tool) DO NOTHING""",jobs)


def reserve_background_request() -> bool:
    day = datetime.now(timezone.utc).date().isoformat()
    with _quota_lock:
        while _upstream_calls and time.monotonic() - _upstream_calls[0] >= 60:
            _upstream_calls.popleft()
        if len(_upstream_calls) >= 35: return False
        with _db_lock, db() as connection:
            row=connection.execute("SELECT calls FROM daily_usage WHERE day=?",(day,)).fetchone()
            if row and int(row["calls"]) >= SYNC_DAILY_BUDGET: return False
    try:
        reserve_upstream_request()
        return True
    except RateLimited:
        return False


def run_sync_once() -> bool:
    with _sync_lock:
        with _db_lock, db() as connection:
            job=connection.execute(
                "SELECT * FROM sync_queue WHERE status='pending' AND due_at<=? ORDER BY due_at LIMIT 1",(now(),)
            ).fetchone()
            if job is None: return False
            connection.execute(
                "UPDATE sync_queue SET status='running',updated_at=? WHERE entity_type=? AND entity_key=? AND tool=?",
                (now(),job["entity_type"],job["entity_key"],job["tool"]),
            )
        if not reserve_background_request():
            with _db_lock, db() as connection:
                connection.execute("UPDATE sync_queue SET status='pending',due_at=?,updated_at=? WHERE entity_type=? AND entity_key=? AND tool=?",
                    ((datetime.now(timezone.utc)+timedelta(minutes=30)).isoformat(),now(),job["entity_type"],job["entity_key"],job["tool"]))
            return False
        try:
            payload=call_provider(job["tool"],json.loads(job["arguments"]))
            save_record(job["entity_type"],job["entity_key"],payload)
            with _db_lock, db() as connection:
                connection.execute("UPDATE sync_queue SET status='pending',due_at=?,attempts=0,last_error=NULL,updated_at=? WHERE entity_type=? AND entity_key=? AND tool=?",
                    ((datetime.now(timezone.utc)+timedelta(seconds=SYNC_INTERVAL_SECONDS)).isoformat(),now(),job["entity_type"],job["entity_key"],job["tool"]))
                connection.execute("UPDATE sync_queue SET last_success_at=? WHERE entity_type=? AND entity_key=? AND tool=?",(now(),job["entity_type"],job["entity_key"],job["tool"]))
        except Exception as exc:
            message=str(exc)[:300]
            retry_delay=timedelta(hours=24) if "404" in message or "not_found" in message.casefold() else timedelta(hours=6)
            retry=datetime.now(timezone.utc)+retry_delay
            with _db_lock, db() as connection:
                connection.execute("UPDATE sync_queue SET status='pending',due_at=?,attempts=attempts+1,last_error=?,updated_at=? WHERE entity_type=? AND entity_key=? AND tool=?",
                    (retry.isoformat(),message,now(),job["entity_type"],job["entity_key"],job["tool"]))
        return True


def sync_worker() -> None:
    while True:
        if not SYNC_ENABLED or not run_sync_once(): time.sleep(20)


def sync_status() -> dict[str, object]:
    with _db_lock, db() as connection:
        counts={row["status"]:row["n"] for row in connection.execute("SELECT status,count(*) n FROM sync_queue GROUP BY status")}
        next_job=connection.execute("SELECT due_at FROM sync_queue WHERE status='pending' ORDER BY due_at LIMIT 1").fetchone()
        errors=connection.execute("SELECT entity_type,entity_key,last_error,updated_at FROM sync_queue WHERE last_error IS NOT NULL ORDER BY updated_at DESC LIMIT 8").fetchall()
        total=connection.execute("SELECT count(*) FROM sync_queue").fetchone()[0]
        completed=connection.execute("SELECT count(*) FROM sync_queue WHERE last_success_at IS NOT NULL").fetchone()[0]
        kingdoms=connection.execute("SELECT count(*) FROM sync_queue WHERE entity_type='kingdom'").fetchone()[0]
        players=connection.execute("SELECT count(*) FROM sync_queue WHERE entity_type='player'").fetchone()[0]
        midnight=datetime.now(timezone.utc).replace(hour=0,minute=0,second=0,microsecond=0).isoformat()
        done_today=connection.execute("SELECT count(*) FROM sync_queue WHERE last_success_at>=?",(midnight,)).fetchone()[0]
        day=datetime.now(timezone.utc).date().isoformat()
        usage=connection.execute("SELECT calls FROM daily_usage WHERE day=?",(day,)).fetchone()
    return {"enabled":SYNC_ENABLED,"interval_hours":24,"queued":int(counts.get("pending",0)),"running":int(counts.get("running",0)),"total":int(total),"completed":int(completed),"kingdoms":int(kingdoms),"players":int(players),"synced_today":int(done_today),"daily_budget":SYNC_DAILY_BUDGET,"upstream_calls_today":int(usage["calls"]) if usage else 0,"next_due_at":next_job["due_at"] if next_job else None,"recent_errors":[dict(row) for row in errors]}


def seed_sync_queue() -> None:
    with _db_lock, db() as connection:
        rows=connection.execute("SELECT entity_type,entity_key,payload,fetched_at FROM records WHERE entity_type IN ('player','kingdom','alliance','kingdom_directory')").fetchall()
    cutoff=datetime.now(timezone.utc)-timedelta(seconds=SYNC_INTERVAL_SECONDS)
    for row in rows:
        try: stale=datetime.fromisoformat(row["fetched_at"])<cutoff
        except ValueError: stale=True
        kind,key,payload=row["entity_type"],row["entity_key"],json.loads(row["payload"])
        if kind=="player": enqueue_sync(kind,key,"get_player",{"id":key,"cached":False},immediate=stale)
        elif kind=="kingdom": enqueue_sync(kind,key,"get_kingdom",{"kid":int(key),"include_member_ids":True},immediate=stale)
        elif kind=="alliance":
            obj=payload.get("alliance",payload) if isinstance(payload,dict) else {}
            args={"aid":int(key)}
            if isinstance(payload,dict) and payload.get("kid") is not None: args["kid"]=int(payload["kid"])
            enqueue_sync(kind,key,"get_alliance",args,immediate=stale)
        elif kind=="kingdom_directory": queue_kingdom_ranges(payload)


def flatten(value: object) -> str:
    if isinstance(value, dict):
        return " ".join([*(str(key) for key in value), *(flatten(v) for v in value.values())])
    if isinstance(value, (list, tuple)):
        return " ".join(flatten(item) for item in value)
    if value is None:
        return ""
    return str(value)


def index_related(entity_type: str, entity_key: str, payload: object) -> None:
    if not isinstance(payload, dict):
        return
    if entity_type == "kingdom":
        kid = payload.get("kid", entity_key)
        for player in payload.get("top_players", []):
            if isinstance(player, dict):
                player_id = player.get("id") or player.get("governor_id")
                if player_id is not None:
                    save_record(
                        "player",
                        str(player_id),
                        {"kid": kid, **player},
                        index_related_records=False,
                    )
        for alliance in payload.get("alliances", []):
            if isinstance(alliance, dict):
                alliance_id = alliance.get("id") or alliance.get("aid")
                if alliance_id is not None:
                    save_record(
                        "alliance",
                        str(alliance_id),
                        {"kid": kid, **alliance},
                        index_related_records=False,
                    )
                member_ids = alliance.get("member_ids") or alliance.get("player_ids") or alliance.get("governor_ids") or []
                if isinstance(member_ids, list):
                    for member in member_ids:
                        pid = (member.get("id") or member.get("governor_id")) if isinstance(member, dict) else member
                        if pid is not None and str(pid).isdigit():
                            enqueue_sync("player", str(pid), "get_player", {"id": str(pid), "cached": False}, immediate=True)
    elif entity_type == "alliance":
        alliance = payload.get("alliance")
        alliance = alliance if isinstance(alliance, dict) else payload
        kid = payload.get("kid", alliance.get("kid"))
        members = payload.get("members", payload.get("roster", []))
        if not isinstance(members, list):
            return
        for member in members:
            if isinstance(member, dict):
                player_id = member.get("id") or member.get("governor_id")
                if player_id is not None:
                    save_record(
                        "player",
                        str(player_id),
                        {
                            "kid": kid,
                            "alliance_id": entity_key,
                            "alliance_name": alliance.get("name"),
                            "alliance_abbr": alliance.get("abbr"),
                            **member,
                        },
                        index_related_records=False,
                    )


def save_record(
    entity_type: str,
    entity_key: str,
    payload: object,
    index_related_records: bool = True,
) -> None:
    save_record_related(entity_type, entity_key, payload, index_related_records)


def save_record_related(
    entity_type: str,
    entity_key: str,
    payload: object,
    index_related_records: bool,
) -> None:
    payload_text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    searchable = f"{entity_type} {entity_key} {flatten(payload)}".casefold()
    with _db_lock, db() as connection:
        connection.execute(
            """INSERT INTO records(entity_type, entity_key, payload, search_text, fetched_at)
               VALUES (?, ?, ?, ?, ?)
               ON CONFLICT(entity_type, entity_key) DO UPDATE SET
                 payload=excluded.payload, search_text=excluded.search_text,
                 fetched_at=excluded.fetched_at""",
            (entity_type, entity_key, payload_text, searchable, now()),
        )
        if FTS_AVAILABLE:
            connection.execute(
                "DELETE FROM records_fts WHERE entity_type=? AND entity_key=?",
                (entity_type, entity_key),
            )
            connection.execute(
                """INSERT INTO records_fts(entity_type, entity_key, payload, search_text)
                   VALUES (?, ?, ?, ?)""",
                (entity_type, entity_key, payload_text, searchable),
            )
    if index_related_records:
        index_related(entity_type, entity_key, payload)
    if entity_type == "player":
        enqueue_sync("player", entity_key, "get_player", {"id": entity_key, "cached": False})
    elif entity_type == "alliance":
        alliance = payload.get("alliance", payload) if isinstance(payload, dict) else {}
        args = {"aid": parse_int(str(entity_key), "alliance id")}
        kid = payload.get("kid", alliance.get("kid")) if isinstance(payload, dict) else None
        if kid is not None: args["kid"] = int(kid)
        enqueue_sync("alliance", entity_key, "get_alliance", args)
    elif entity_type == "kingdom":
        try: kid = int(entity_key)
        except ValueError: kid = 0
        if kid: enqueue_sync("kingdom", entity_key, "get_kingdom", {"kid": kid, "include_member_ids": True})
    elif entity_type == "kingdom_directory":
        queue_kingdom_ranges(payload)


def get_recent_record(entity_type: str, entity_key: str, max_age_seconds: int = 300):
    with _db_lock, db() as connection:
        row = connection.execute(
            "SELECT payload, fetched_at FROM records WHERE entity_type=? AND entity_key=?",
            (entity_type, entity_key),
        ).fetchone()
    if row is None:
        return None
    fetched_at = datetime.fromisoformat(row["fetched_at"])
    age = (datetime.now(timezone.utc) - fetched_at).total_seconds()
    if age > max_age_seconds:
        return None
    return json.loads(row["payload"]), row["fetched_at"]


def call_provider(tool: str, arguments: dict[str, object]) -> object:
    global _rpc_id
    if not MCP_KEY:
        raise RuntimeError("JEABSLIST_API_KEY is not configured")
    _rpc_id += 1
    request_body = json.dumps(
        {
            "jsonrpc": "2.0",
            "id": _rpc_id,
            "method": "tools/call",
            "params": {"name": tool, "arguments": arguments},
        }
    ).encode()
    request = Request(
        MCP_URL,
        data=request_body,
        headers={
            "Authorization": f"Bearer {MCP_KEY}",
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
            "MCP-Protocol-Version": "2025-03-26",
            "User-Agent": "C2MCore/0.1 (Kingshot community tracker)",
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=40) as response:
            reply = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:500]
        raise RuntimeError(f"Jeabslist returned HTTP {exc.code}: {detail}") from exc
    except (URLError, TimeoutError) as exc:
        raise RuntimeError(f"Jeabslist request failed: {exc}") from exc

    if "error" in reply:
        raise RuntimeError(str(reply["error"].get("message", "Jeabslist MCP error")))
    result = reply.get("result", {})
    if result.get("isError"):
        detail = " ".join(
            item.get("text", "") for item in result.get("content", []) if item.get("type") == "text"
        )
        raise RuntimeError(detail or "Jeabslist tool call failed")
    structured = result.get("structuredContent")
    if structured is not None:
        return structured
    text_blocks = [
        item.get("text", "")
        for item in result.get("content", [])
        if item.get("type") == "text"
    ]
    if len(text_blocks) == 1:
        try:
            return json.loads(text_blocks[0])
        except json.JSONDecodeError:
            pass
    return result


def parse_int(value: str, label: str) -> int:
    if not re.fullmatch(r"\d+", value):
        raise ValueError(f"{label} must contain digits only")
    return int(value)


class Handler(BaseHTTPRequestHandler):
    server_version = "C2MCore/0.1"

    def log_message(self, fmt: str, *args: object) -> None:
        print(f"[{self.log_date_time_string()}] {fmt % args}")

    def send_json(self, status: int, value: object) -> None:
        body = json.dumps(value, ensure_ascii=False, default=str).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802 - BaseHTTPRequestHandler API
        parsed = urlparse(self.path)
        parts = [unquote(part) for part in parsed.path.strip("/").split("/")]
        query = parse_qs(parsed.query)
        try:
            if parsed.path in ("/", "/index.html"):
                body = (ROOT / "index.html").read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(body)
                return
            # Shareable player URL: /{kingdom_id}/{governor_id}
            if len(parts) == 2 and all(re.fullmatch(r"\d+", part) for part in parts):
                body = (ROOT / "index.html").read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(body)
                return
            if len(parts) == 2 and parts[0] == "kingdom" and re.fullmatch(r"\d+", parts[1]):
                body = (ROOT / "index.html").read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(body)
                return
            if parsed.path == "/openapi.json":
                body = (ROOT / "openapi.json").read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "application/vnd.oai.openapi+json;version=3.1")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            if parsed.path == "/health":
                self.send_json(200, {"ok": True, "service": "c2mcore-api", "index": "sqlite", "sync": "enabled" if SYNC_ENABLED else "disabled"})
                return
            if parts[:2] != ["api", "v1"]:
                self.send_json(404, {"error": "not_found"})
                return
            if parts[2:] == ["sync", "status"]:
                self.send_json(200, sync_status())
                return
            if parts[2:] == ["search"]:
                self.search(query)
                return

            extended = self.route_extended(parts, query)
            if extended is None:
                entity_type, entity_key, tool, arguments = self.route_entity(parts, query)
            else:
                entity_type, entity_key, tool, arguments = extended
            refresh = query.get("refresh", ["0"])[0] == "1"
            if not refresh:
                cached_record = get_recent_record(entity_type, entity_key)
                if cached_record is not None:
                    payload, fetched_at = cached_record
                    self.send_json(
                        200,
                        {"data": payload, "source": "local-cache", "fetched_at": fetched_at},
                    )
                    return
            if tool == "get_player":
                # We already serve C2MCore's own fresh cache above. On a miss,
                # let Jeabslist resolve an unseen governor instead of asking
                # it to return only its own stored copy (which yields 404).
                arguments["cached"] = False
            reserve_upstream_request()
            payload = call_provider(tool, arguments)
            fetched_at = now()
            save_record(entity_type, entity_key, payload)
            self.send_json(
                200,
                {"data": payload, "source": "jeabslist", "fetched_at": fetched_at},
            )
        except ValueError as exc:
            self.send_json(400, {"error": "invalid_request", "message": str(exc)})
        except RateLimited as exc:
            self.send_json(429, {"error": "rate_limited", "message": str(exc)})
        except RuntimeError as exc:
            self.send_json(502, {"error": "upstream_error", "message": str(exc)})
        except Exception as exc:
            self.send_json(500, {"error": "internal_error", "message": str(exc)})

    def do_HEAD(self) -> None:  # noqa: N802 - BaseHTTPRequestHandler API
        parsed = urlparse(self.path)
        if parsed.path in ("/", "/index.html", "/openapi.json", "/health"):
            self.send_response(200)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        self.send_response(404)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def route_entity(
        self, parts: list[str], query: dict[str, list[str]]
    ) -> tuple[str, str, str, dict[str, object]]:
        if len(parts) == 4 and parts[2] == "players":
            governor_id = parts[3]
            if not re.fullmatch(r"\d+", governor_id):
                raise ValueError("governor id must contain digits only")
            return "player", governor_id, "get_player", {"id": governor_id}
        if len(parts) == 6 and parts[2] == "kingdoms" and parts[4] == "players":
            kid = parse_int(parts[3], "kingdom id")
            governor_id = parts[5]
            if not re.fullmatch(r"\d+", governor_id):
                raise ValueError("governor id must contain digits only")
            # Jeabslist resolves a governor globally by governor ID; keep kid in
            # the C2MCore URL for shareability, but do not send an unsupported arg.
            return "player", governor_id, "get_player", {"id": governor_id}
        if len(parts) == 4 and parts[2] == "alliances":
            aid = parse_int(parts[3], "alliance id")
            args: dict[str, object] = {"aid": aid}
            if "kid" in query:
                args["kid"] = parse_int(query["kid"][0], "kingdom id")
            return "alliance", str(aid), "get_alliance", args
        if len(parts) == 4 and parts[2] == "kingdoms":
            kid = parse_int(parts[3], "kingdom id")
            args = {"kid": kid}
            if query.get("view", [""])[0] == "kvk":
                return "kingdom_kvk", str(kid), "get_kingdom_war_record", args
            if query.get("view", [""])[0] == "forecast":
                return "kingdom_forecast", str(kid), "get_war_forecast", args
            return "kingdom", str(kid), "get_kingdom", args
        raise ValueError("use /players/{id}, /alliances/{aid}, or /kingdoms/{kid}")

    def route_extended(
        self, parts: list[str], query: dict[str, list[str]]
    ) -> tuple[str, str, str, dict[str, object]] | None:
        """Explicit read-only routes for Jeabslist's documented community tools."""
        if parts == ["api", "v1", "kingdoms", "index"]:
            return "kingdom_directory", "transfer-groups", "get_transfer_groups", {}

        if len(parts) == 5 and parts[:3] == ["api", "v1", "players"]:
            pid, section = parts[3], parts[4]
            if not re.fullmatch(r"\d+", pid):
                raise ValueError("governor id must contain digits only")
            tools = {
                "standings": "get_player_standings", "heroes": "get_player_hero_gear",
                "history": "get_player_history", "prep": "get_player_prep",
                "events": "get_player_events", "island": "get_island",
            }
            if section not in tools:
                raise ValueError("player section must be standings, heroes, history, prep, events, or island")
            args: dict[str, object] = {"id": pid}
            for name in ("limit", "offset", "since", "season", "event_id", "kid", "start"):
                if name in query:
                    args[name] = parse_int(query[name][0], name)
            return f"player_{section}", pid, tools[section], args

        if len(parts) == 5 and parts[:3] == ["api", "v1", "kingdoms"]:
            kid, section = parse_int(parts[3], "kingdom id"), parts[4]
            args: dict[str, object] = {"kid": kid}
            route = {
                "map": ("kingdom_map", "get_kingdom_map"),
                "calendar": ("kingdom_calendar", "get_kingdom_calendar"),
                "events": ("kingdom_events", "get_kingdom_events"),
                "kvk": ("kingdom_kvk", "get_kingdom_war_record"),
                "prep": ("kingdom_war_prep", "get_kingdom_war_prep"),
                "forecast": ("kingdom_forecast", "get_war_forecast"),
                "tyrant": ("kingdom_tyrant", "get_tyrant"),
            }
            if section == "leaderboard":
                args["type"] = parse_int(query.get("type", ["3"])[0], "type")
                key = str(args["type"])
                return "kingdom_leaderboard", f"{kid}:{key}", "get_kingdom_leaderboard", args
            if section not in route:
                return None
            entity_type, tool = route[section]
            for name in ("x", "y", "r", "limit", "alliance_id", "from", "season", "board"):
                if name in query: args[name] = parse_int(query[name][0], name)
            for name in ("cached", "refresh", "members"):
                if name in query: args[name] = query[name][0] in ("1", "true", "yes")
            if section == "map" and all(k in query for k in ("x", "y", "r")):
                if not 0 <= args["x"] <= 1200 or not 0 <= args["y"] <= 1200 or not 0 <= args["r"] <= 30:
                    raise ValueError("map zone requires x/y between 0 and 1200 and radius between 0 and 30")
            if section == "map":
                args.setdefault("limit", 5000)
            if section == "map" and "limit" in args and not 1 <= args["limit"] <= 5000:
                raise ValueError("map limit must be between 1 and 5000")
            if section == "map" and all(k in query for k in ("x", "y", "r")):
                entity_type = "kingdom_map_area"
                key = f"{kid}:{args['x']}:{args['y']}:{args['r']}"
            else:
                key = str(kid)
            return entity_type, key, tool, args

        if parts == ["api", "v1", "transfer", "groups"]:
            args = {"event": parse_int(query["event"][0], "event")} if "event" in query else {}
            return "transfer_groups", str(args.get("event", "current")), "get_transfer_groups", args
        return None

    def search(self, query: dict[str, list[str]]) -> None:
        term = query.get("q", [""])[0].strip().casefold()
        if len(term) < 2:
            raise ValueError("q must be at least 2 characters")
        limit = min(100, max(1, parse_int(query.get("limit", ["20"])[0], "limit")))
        kind = query.get("type", ["all"])[0]
        type_groups = {
            "all": None,
            "player": ["player"],
            "alliance": ["alliance"],
            "kingdom": ["kingdom"],
            "kvk": ["kingdom_kvk", "kingdom_forecast"],
        }
        if kind not in type_groups:
            raise ValueError("type must be all, player, alliance, kingdom, or kvk")
        entity_types = type_groups[kind]
        tokens = re.findall(r"(?u)\w+", term)
        if not tokens:
            raise ValueError("q must include letters or numbers")
        fts_query = " AND ".join(f'"{token}"*' for token in tokens)
        def find_rows():
            with _db_lock, db() as connection:
                if FTS_AVAILABLE:
                    type_clause = "" if entity_types is None else (
                        " AND r.entity_type IN (" + ",".join("?" for _ in entity_types) + ")"
                    )
                    params = [fts_query, *(entity_types or []), limit]
                    return connection.execute(
                        f"""SELECT r.entity_type, r.entity_key, r.payload, r.fetched_at
                           FROM records_fts f JOIN records r
                             ON r.entity_type=f.entity_type AND r.entity_key=f.entity_key
                           WHERE records_fts MATCH ?{type_clause}
                           ORDER BY bm25(records_fts) LIMIT ?""",
                        params,
                    ).fetchall()
                type_clause = "" if entity_types is None else (
                    " AND entity_type IN (" + ",".join("?" for _ in entity_types) + ")"
                )
                params = [f"%{term}%", *(entity_types or []), limit]
                return connection.execute(
                    f"""SELECT entity_type, entity_key, payload, fetched_at
                       FROM records WHERE search_text LIKE ?{type_clause}
                       ORDER BY fetched_at DESC LIMIT ?""",
                    params,
                ).fetchall()

        rows = find_rows()
        if not rows:
            candidates: list[tuple[str, str, dict[str, object]]] = []
            if re.fullmatch(r"\d{5,16}", term):
                if kind in ("all", "player"):
                    candidates.append(("player", "get_player", {"id": term, "cached": True}))
                if kind in ("all", "alliance"):
                    candidates.append(("alliance", "get_alliance", {"aid": int(term)}))
            elif re.fullmatch(r"\d{1,4}", term) and kind in ("all", "kingdom"):
                candidates.append(("kingdom", "get_kingdom", {"kid": int(term)}))

            for entity_type, tool, arguments in candidates:
                reserve_upstream_request()
                try:
                    payload = call_provider(tool, arguments)
                except RuntimeError as exc:
                    if "HTTP 404" in str(exc) or "not_found" in str(exc).casefold():
                        continue
                    raise
                if not isinstance(payload, dict) or not any(
                    key in payload and payload[key] not in (None, "", {}, [])
                    for key in ("id", "name", "nick_name", "nickname", "governor_id", "player", "alliance", "kid", "power")
                ):
                    continue
                save_record(entity_type, term, payload)
                rows = find_rows()
                if rows:
                    break
        results = [
            {
                "type": row["entity_type"],
                "id": row["entity_key"],
                "data": json.loads(row["payload"]),
                "fetched_at": row["fetched_at"],
            }
            for row in rows
        ]
        self.send_json(200, {"query": term, "results": results, "count": len(results)})


def main() -> None:
    init_db()
    seed_sync_queue()
    if SYNC_ENABLED:
        threading.Thread(target=sync_worker, name="c2mcore-daily-sync", daemon=True).start()
    httpd = ThreadingHTTPServer((BIND, PORT), Handler)
    print(f"C2MCore API listening on http://{BIND}:{PORT}")
    httpd.serve_forever()


if __name__ == "__main__":
    main()
