"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatDateTime, formatPower } from "@/lib/format";

export interface KvkRow {
  id: string;
  a: number;
  b: number;
  /** Probabilité de victoire de A (figée à l'annonce, sinon calculée). */
  prob: number | null;
  frozen: boolean;
  scoreA: number | null;
  scoreB: number | null;
  winner: number | null;
  updatedAt: string | null;
}

interface Detail {
  scoreA: string | null;
  scoreB: string | null;
  winner: number | null;
  scoresUpdatedAt: string | null;
  days: { day: number; name: string; status: string; a: number; b: number }[] | null;
  daysLocked: boolean;
}

const SORTS = {
  default: "Affiches",
  close: "Plus serrés",
  gap: "Plus gros écarts",
  favorite: "Gros favoris",
} as const;

const PAGE = 30;
const POLL_MS = 60_000;

function Gauge({ p, a, b }: { p: number; a: number; b: number }) {
  const pa = Math.round(p * 100);
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="num">#{a} · {pa} %</span>
        <span className="num">{100 - pa} % · #{b}</span>
      </div>
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={`#${a} ${pa} %, #${b} ${100 - pa} %`}>
        <div className="bg-series-a" style={{ width: `${pa}%` }} />
        <div className="flex-1 bg-series-b" />
      </div>
    </div>
  );
}

function MatchDetail({ id, a, b, premium, onScores }: { id: string; a: number; b: number; premium: boolean; onScores: (id: string, d: Detail) => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState(false);
  const report = useRef(onScores);
  useEffect(() => {
    report.current = onScores;
  }, [onScores]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/ui/kvk/${id}`);
        const json = (await res.json()) as { ok: boolean; match?: Detail };
        if (alive && json.ok && json.match) {
          setD(json.match);
          report.current(id, json.match);
        } else if (alive) setError(true);
      } catch {
        if (alive) setError(true);
      }
    };
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), POLL_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [id]);

  if (error) return <p className="mt-3 text-sm text-dim">Détail indisponible pour le moment.</p>;
  if (!d) return <p className="mt-3 animate-pulse text-sm text-dim">Relevé des scores en direct…</p>;

  return (
    <div className="mt-4 space-y-3 border-t border-line/70 pt-3 text-sm">
      <div className="flex items-center justify-between text-xs text-dim">
        <span>{d.scoresUpdatedAt ? `Scores relevés le ${formatDateTime(new Date(d.scoresUpdatedAt))}` : "Pas encore de scores"}</span>
        <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-good" />direct · actualisé chaque minute</span>
      </div>
      {d.days && d.days.length > 0 && (
        <table className="w-full">
          <thead>
            <tr className="text-xs uppercase tracking-wider text-dim">
              <th className="py-1 text-left">Jour</th><th className="py-1 text-right">#{a}</th><th className="py-1 text-right">#{b}</th><th className="py-1 text-right">Statut</th>
            </tr>
          </thead>
          <tbody>
            {d.days.map((day) => (
              <tr key={day.day} className="border-t border-line/50">
                <td className="py-1">{day.name}</td>
                <td className={`num py-1 text-right ${day.a > day.b ? "font-semibold text-ink" : "text-dim"}`}>{formatPower(day.a)}</td>
                <td className={`num py-1 text-right ${day.b > day.a ? "font-semibold text-ink" : "text-dim"}`}>{formatPower(day.b)}</td>
                <td className="py-1 text-right text-xs text-dim">{day.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {d.daysLocked && !premium && (
        <p className="rounded-lg border border-gold/30 bg-gold-soft px-3 py-2 text-xs">
          Scores jour par jour : <Link href="/account" className="font-semibold text-gold hover:underline">fonction Premium</Link>.
        </p>
      )}
      <div className="flex gap-4 text-xs">
        <Link href={`/kingdoms/${a}`} className="text-gold hover:underline">Royaume #{a}</Link>
        <Link href={`/kingdoms/${b}`} className="text-gold hover:underline">Royaume #{b}</Link>
        <Link href={`/kvk/predict?a=${a}&b=${b}`} className="ml-auto text-gold hover:underline">Simulateur{premium ? "" : " (Premium)"} →</Link>
      </div>
    </div>
  );
}

/**
 * Tableau KvK interactif : filtre par royaume, tris, scores rafraîchis chaque
 * minute, détail en direct d'un match au clic.
 */
export function KvkBoard({ rows: initial, premium }: { rows: KvkRow[]; premium: boolean }) {
  const [rows, setRows] = useState(initial);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("default");
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [lastPoll, setLastPoll] = useState<Date | null>(null);

  useEffect(() => {
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/ui/kvk");
        const json = (await res.json()) as { matches: { id: string; scoreA: string | null; scoreB: string | null; winnerKingdomId: number | null; scoresUpdatedAt: string | null }[] };
        const byId = new Map(json.matches.map((m) => [m.id, m]));
        setRows((rs) =>
          rs.map((r) => {
            const m = byId.get(r.id);
            return m ? { ...r, scoreA: m.scoreA != null ? Number(m.scoreA) : null, scoreB: m.scoreB != null ? Number(m.scoreB) : null, winner: m.winnerKingdomId, updatedAt: m.scoresUpdatedAt } : r;
          }),
        );
        setLastPoll(new Date());
      } catch {
        /* réseau : nouvel essai à la prochaine minute */
      }
    };
    const t = setInterval(poll, POLL_MS);
    return () => clearInterval(t);
  }, []);

  const onScores = useCallback(
    (id: string, d: Detail) =>
      setRows((rs) => rs.map((r) => (r.id === id ? { ...r, scoreA: d.scoreA != null ? Number(d.scoreA) : null, scoreB: d.scoreB != null ? Number(d.scoreB) : null, winner: d.winner, updatedAt: d.scoresUpdatedAt } : r))),
    [],
  );

  const shown = useMemo(() => {
    const q = query.replace(/[^\d]/g, "");
    let out = q ? rows.filter((r) => String(r.a).includes(q) || String(r.b).includes(q)) : rows;
    const gap = (r: KvkRow) => (r.scoreA != null && r.scoreB != null && r.scoreA + r.scoreB > 0 ? Math.abs(r.scoreA - r.scoreB) / (r.scoreA + r.scoreB) : -1);
    if (sort === "close") out = [...out].sort((x, y) => Math.abs((x.prob ?? 0) - 0.5) - Math.abs((y.prob ?? 0) - 0.5));
    if (sort === "favorite") out = [...out].sort((x, y) => Math.abs((y.prob ?? 0.5) - 0.5) - Math.abs((x.prob ?? 0.5) - 0.5));
    if (sort === "gap") out = [...out].sort((x, y) => gap(y) - gap(x));
    return out;
  }, [rows, query, sort]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE);
          }}
          inputMode="numeric"
          placeholder="Mon royaume…"
          aria-label="Filtrer par royaume"
          className="h-9 w-40 rounded-lg border border-line bg-bg/70 px-3 text-sm placeholder:text-dim focus:border-gold focus:outline-none"
        />
        <div className="flex flex-wrap gap-1">
          {Object.entries(SORTS).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setSort(k as keyof typeof SORTS)}
              className={`rounded-lg border px-3 py-1.5 text-xs ${sort === k ? "border-gold bg-gold-soft text-gold" : "border-line text-dim hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-dim">
          {shown.length} affiche{shown.length > 1 ? "s" : ""}{lastPoll && ` · scores vérifiés à ${lastPoll.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`}
        </span>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-dim">Aucune affiche pour ce royaume.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.slice(0, limit).map((r) => {
            const isOpen = open === r.id;
            const leader = r.scoreA != null && r.scoreB != null && r.scoreA !== r.scoreB ? (r.scoreA > r.scoreB ? r.a : r.b) : null;
            return (
              <div key={r.id} className={`rounded-xl border bg-elev-2/60 p-4 ${isOpen ? "border-gold/60 md:col-span-2" : "border-line"}`}>
                <button onClick={() => setOpen(isOpen ? null : r.id)} className="block w-full text-left" aria-expanded={isOpen}>
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className="font-semibold text-gold">#{r.a}</span>
                    <span className="text-[10px] uppercase tracking-widest text-dim">
                      {r.winner ? `vainqueur #${r.winner}` : r.prob == null ? "données insuffisantes" : r.frozen ? "pronostic figé" : "pronostic"}
                    </span>
                    <span className="font-semibold text-gold">#{r.b}</span>
                  </div>
                  {r.prob != null ? <Gauge p={r.prob} a={r.a} b={r.b} /> : <div className="h-2 rounded-full bg-line" />}
                  {r.scoreA != null && r.scoreB != null && (
                    <div className="mt-2 flex items-center justify-between text-sm">
                      <span className={`num ${leader === r.a ? "font-semibold text-ink" : "text-dim"}`}>{formatPower(r.scoreA)}</span>
                      <span className="text-[10px] uppercase tracking-wider text-dim">préparation</span>
                      <span className={`num ${leader === r.b ? "font-semibold text-ink" : "text-dim"}`}>{formatPower(r.scoreB)}</span>
                    </div>
                  )}
                </button>
                {isOpen && <MatchDetail id={r.id} a={r.a} b={r.b} premium={premium} onScores={onScores} />}
              </div>
            );
          })}
        </div>
      )}
      {shown.length > limit && (
        <button onClick={() => setLimit((l) => l + PAGE)} className="mt-4 w-full rounded-lg border border-line py-2 text-sm text-dim hover:text-ink">
          Afficher plus ({shown.length - limit} restantes)
        </button>
      )}
    </div>
  );
}
