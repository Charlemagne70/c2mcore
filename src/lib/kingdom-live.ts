import { msg } from "@/i18n/translate";
/**
 * Données « en direct » d'un royaume relues à la source : événements
 * spéciaux en cours, course de préparation KvK et Flamedragon Tyrant.
 * Lecture tolérante, dates en millisecondes (sérialisables vers le navigateur).
 */

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const ms = (v: unknown) => (num(v) ? num(v)! * 1000 : null);

/** Avatar relatif de la source (« /avatars/… ») en adresse complète. */
export const sourceAvatar = (v: unknown) => {
  const s = str(v);
  return s ? (s.startsWith("/") ? `https://jeabslist.com${s}` : s) : null;
};

export interface BoardEntry {
  rank: number;
  playerId: string | null;
  name: string;
  alliance: string | null;
  kingdomId: number | null;
  score: number | null;
}

function readEntries(v: unknown, limit: number): BoardEntry[] {
  return arr(v)
    .map(obj)
    .flatMap((e) => {
      const rank = num(e.rank);
      if (rank == null) return [];
      const id = e.player_id ?? e.fid;
      return [{
        rank,
        playerId: typeof id === "string" || typeof id === "number" ? String(id) : null,
        name: str(e.name) ?? "?",
        alliance: str(e.alliance) ?? str(e.abbr),
        kingdomId: num(e.kingdom_id) ?? num(e.kid),
        score: num(e.score),
      }];
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit);
}

/* ── Événements spéciaux du royaume ─────────────────────────────────── */

export interface KingdomEvent {
  id: number;
  name: string;
  startAt: number | null;
  endAt: number | null;
  running: boolean;
  final: boolean;
  /** Jour du classement affiché (ms) et date du relevé. */
  boardDay: number | null;
  capturedAt: number | null;
  entries: BoardEntry[];
  /** Score du dernier rang récompensé (seuil), s'il est connu. */
  cutoff: { rank: number; score: number } | null;
}

export interface KingdomEvents {
  events: KingdomEvent[];
  upcoming: { id: number; name: string; startAt: number | null; endAt: number | null }[];
}

export function readKingdomEvents(raw: unknown, limit = 20): KingdomEvents {
  const d = obj(raw);
  return {
    events: arr(d.events)
      .map(obj)
      .flatMap((e) => {
        const id = num(e.id);
        if (id == null) return [];
        const b = obj(e.board);
        const c = obj(arr(b.cutoff)[0]);
        return [{
          id,
          name: str(e.name) ?? `Événement ${id}`,
          startAt: ms(e.start_ts),
          endAt: ms(e.end_ts),
          running: e.status === "running",
          final: b.final === true,
          boardDay: ms(b.day),
          capturedAt: ms(b.captured_at),
          entries: readEntries(b.entries, limit),
          cutoff: num(c.rank) != null && num(c.score) != null ? { rank: num(c.rank)!, score: num(c.score)! } : null,
        }];
      }),
    upcoming: arr(d.upcoming)
      .map(obj)
      .flatMap((e) => (num(e.id) != null ? [{ id: num(e.id)!, name: str(e.name) ?? "?", startAt: ms(e.begin_ts), endAt: ms(e.end_ts) }] : [])),
  };
}

/* ── Course de préparation KvK ───────────────────────────────────────── */

export interface WarPrep {
  season: number | null;
  kid: number;
  opponent: number | null;
  phase: string | null;
  active: boolean;
  day: number | null;
  daysTotal: number | null;
  battleAt: number | null;
  totals: { kid: number | null; opponent: number | null };
  winner: number | null;
  days: { stage: number; state: string | null; kid: number | null; opponent: number | null; leader: number | null; opensAt: number | null }[];
  history: { season: number; opponent: number | null; points: number | null; opponentPoints: number | null; winner: number | null; battleAt: number | null }[];
  board: { final: boolean; capturedAt: number | null; entries: BoardEntry[] } | null;
}

export function readWarPrep(raw: unknown, limit = 30): WarPrep | null {
  const d = obj(raw);
  const kid = num(d.kid);
  if (kid == null) return null;
  const t = obj(d.totals);
  const b = obj(d.board);
  return {
    season: num(d.season),
    kid,
    opponent: num(d.opponent_kid),
    phase: str(d.phase),
    active: d.active === true,
    day: num(d.day),
    daysTotal: num(d.days_total),
    battleAt: ms(d.battle_ts),
    totals: { kid: num(t.kid), opponent: num(t.opponent) },
    winner: num(d.prep_winner_kid) ?? (d.phase === "done" ? num(d.leader_kid) : null),
    days: arr(d.days)
      .map(obj)
      .flatMap((x) => {
        const stage = num(x.stage);
        const p = obj(x.points);
        return stage == null ? [] : [{ stage, state: str(x.state), kid: num(p.kid), opponent: num(p.opponent), leader: num(x.leader_kid), opensAt: ms(x.opens_at) }];
      })
      .sort((a, b) => a.stage - b.stage),
    history: arr(d.seasons)
      .map(obj)
      .flatMap((s) =>
        num(s.season) == null
          ? []
          : [{ season: num(s.season)!, opponent: num(s.opponent_kid), points: num(s.points), opponentPoints: num(s.opponent_points), winner: num(s.prep_winner_kid), battleAt: ms(s.battle_ts) }],
      )
      .sort((a, b) => b.season - a.season),
    board: arr(b.entries).length ? { final: b.final === true, capturedAt: ms(b.captured_at), entries: readEntries(b.entries, limit) } : null,
  };
}

/* ── Flamedragon Tyrant ──────────────────────────────────────────────── */

export interface Tyrant {
  playerId: string | null;
  name: string;
  kingdomId: number | null;
  alliance: string | null;
  avatar: string | null;
  crownedAt: number | null;
  termEndAt: number | null;
  hallSeason: number | null;
}

function readTyrant(v: unknown): Tyrant | null {
  const t = obj(v);
  const name = str(t.name);
  if (!name) return null;
  const fid = t.fid ?? t.player_id;
  return {
    playerId: typeof fid === "string" || typeof fid === "number" ? String(fid) : null,
    name,
    kingdomId: num(t.kid),
    alliance: str(t.abbr),
    avatar: sourceAvatar(t.avatar),
    crownedAt: ms(t.crowned_at),
    termEndAt: ms(t.term_end_ts) || null,
    hallSeason: num(t.attributed_hall_season) ?? num(t.hall_season),
  };
}

export interface TyrantDivision {
  groupId: number;
  kidMin: number | null;
  kidMax: number | null;
  kingdoms: number | null;
  outcome: string | null;
  tyrant: Tyrant | null;
  reigns: number | null;
}

function readDivision(v: unknown): TyrantDivision | null {
  const g = obj(v);
  const groupId = num(g.group_id);
  if (groupId == null) return null;
  return {
    groupId,
    kidMin: num(g.kid_min),
    kidMax: num(g.kid_max),
    kingdoms: num(g.kingdom_count),
    outcome: str(g.outcome),
    tyrant: readTyrant(g.tyrant),
    reigns: num(g.reign_count) ?? num(g.crown_count),
  };
}

export const TYRANT_PHASES: Record<string, string> = {
  preview: msg("Annonce"),
  signup: msg("Inscriptions"),
  battle: msg("Combat"),
  war: msg("Combat"),
  ended: msg("Terminé"),
  rest: msg("Pause"),
};

export interface TyrantOverview {
  phase: { key: string | null; label: string; startAt: number | null; endAt: number | null; stateEndAt: number | null } | null;
  schedule: { name: string; startAt: number | null; endAt: number | null; status: string | null }[];
  divisions: TyrantDivision[];
  capturedAt: number | null;
}

export function readTyrantOverview(raw: unknown): TyrantOverview {
  const d = obj(raw);
  const p = obj(d.phase);
  const key = str(p.key);
  return {
    phase: key || str(p.label) ? { key, label: (key && TYRANT_PHASES[key]) ?? str(p.label) ?? "—", startAt: ms(p.start_ts), endAt: ms(p.end_ts), stateEndAt: ms(p.state_end_ts) } : null,
    schedule: arr(obj(d.schedule).sub_events)
      .map(obj)
      .flatMap((e) => (str(e.name) ? [{ name: str(e.name)!, startAt: ms(e.begin_ts), endAt: ms(e.end_ts), status: str(e.status) }] : []))
      .sort((a, b) => (a.startAt ?? 0) - (b.startAt ?? 0)),
    divisions: arr(d.groups).flatMap((g) => readDivision(g) ?? []).sort((a, b) => a.groupId - b.groupId),
    capturedAt: ms(obj(d.summary).last_captured_at),
  };
}

export interface TyrantGroup {
  division: TyrantDivision;
  hall: (Tyrant & { reignsByPlayer: number | null })[];
  kingdoms: { kid: number; topPower: number | null; players: number | null; grade: string | null; crowns: number }[];
}

export function readTyrantGroup(raw: unknown): TyrantGroup | null {
  const d = obj(raw);
  const division = readDivision(d.group);
  if (!division) return null;
  return {
    division,
    hall: arr(d.hall)
      .flatMap((h) => {
        const t = readTyrant(h);
        return t ? [{ ...t, reignsByPlayer: num(obj(h).reign_count_by_player) }] : [];
      })
      .sort((a, b) => (b.hallSeason ?? 0) - (a.hallSeason ?? 0)),
    kingdoms: arr(d.kingdoms)
      .map(obj)
      .flatMap((k) =>
        num(k.kid) == null ? [] : [{ kid: num(k.kid)!, topPower: num(k.top_power), players: num(k.player_count), grade: str(k.grade), crowns: num(k.tyrant_crowns) ?? 0 }],
      ),
  };
}

/** Division Tyrant d'un royaume (réponse « kid »). */
export function readTyrantKingdom(raw: unknown): (TyrantDivision & { kid: number; crowns: number }) | null {
  const d = obj(raw);
  const division = readDivision(d);
  const kid = num(d.kid);
  return division && kid != null ? { ...division, kid, crowns: num(d.crown_count) ?? 0 } : null;
}
