"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Glyph } from "@/components/glyphs";
import { setMyKingdom, useMyKingdom } from "@/components/my-kingdom";
import { formatDateTime, formatPower } from "@/lib/format";
import { useLocale, useT } from "@/i18n/client";
import { msg } from "@/i18n/translate";
import type { T } from "@/i18n/translate";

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
  /** Vainqueur de la préparation et issue de la bataille vue de A (conquered, defended, lost, repelled). */
  prepWinner?: number | null;
  outcome?: string | null;
  /** Puissance de référence (top 100, sinon totale). */
  powerA?: number | null;
  powerB?: number | null;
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
  default: msg("Affiches"),
  close: msg("Plus serrés"),
  gap: msg("Plus gros écarts"),
  favorite: msg("Gros favoris"),
} as const;

const PAGE = 30;
const POLL_MS = 60_000;

/** Issue de la bataille, racontée du point de vue du vainqueur. */
function outcomeLabel(r: KvkRow, t: T): string | null {
  switch (r.outcome) {
    case "conquered": return t("#{x} conquiert #{y}", { x: r.a, y: r.b });
    case "defended": return t("#{x} repousse #{y}", { x: r.a, y: r.b });
    case "lost": return t("#{x} conquiert #{y}", { x: r.b, y: r.a });
    case "repelled": return t("#{x} repousse #{y}", { x: r.b, y: r.a });
    default: return r.winner ? t("Victoire de #{id}", { id: r.winner }) : null;
  }
}

function Side({ id, pct, power, won, mine, align }: { id: number; pct: number | null; power: number | null | undefined; won: boolean; mine: boolean; align: "left" | "right" }) {
  const right = align === "right";
  const t = useT();
  return (
    <div className={`min-w-0 ${right ? "text-right" : ""}`}>
      <div className={`flex items-center gap-1.5 ${right ? "justify-end" : ""}`}>
        {won && !right && <span className="text-gold" title={t("Vainqueur")}>{Glyph.crown("h-4 w-4")}</span>}
        <span className={`num text-lg font-black ${won ? "text-gold-hi" : "text-ink"}`}>#{id}</span>
        {mine && <span className="rounded bg-gold/15 px-1 text-[10px] font-bold text-gold" title={t("Mon royaume")}>★</span>}
        {won && right && <span className="text-gold" title={t("Vainqueur")}>{Glyph.crown("h-4 w-4")}</span>}
      </div>
      <div className={`flex items-baseline gap-1.5 ${right ? "justify-end" : ""}`}>
        <span className={`h-2 w-2 shrink-0 rounded-full ${right ? "order-2 bg-series-b" : "bg-series-a"}`} aria-hidden />
        <span className="num text-2xl font-bold leading-tight text-ink">{pct != null ? `${pct} %` : "—"}</span>
      </div>
      <div className="num text-[11px] text-dim">{power != null ? t("top 100 · {v}", { v: formatPower(power) }) : t("puissance inconnue")}</div>
    </div>
  );
}

function MatchDetail({ id, a, b, premium, onScores }: { id: string; a: number; b: number; premium: boolean; onScores: (id: string, d: Detail) => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState(false);
  const t = useT();
  const { tag } = useLocale();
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
    const timer = setInterval(() => document.visibilityState === "visible" && load(), POLL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [id]);

  if (error) return <p className="mt-3 text-sm text-dim">{t("Détail indisponible pour le moment.")}</p>;
  if (!d) return <p className="mt-3 animate-pulse text-sm text-dim">{t("Relevé des scores en direct…")}</p>;

  return (
    <div className="mt-4 space-y-3 border-t border-line/70 pt-3 text-sm">
      <div className="flex items-center justify-between text-xs text-dim">
        <span>{d.scoresUpdatedAt ? t("Scores relevés le {date}", { date: formatDateTime(new Date(d.scoresUpdatedAt), tag) }) : t("Pas encore de scores")}</span>
        <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-good" />{t("direct · actualisé chaque minute")}</span>
      </div>
      {d.days && d.days.length > 0 && (
        <div>
          <div className="mb-1.5 grid grid-cols-[2.5rem_1fr_1fr] gap-2 text-[11px] uppercase tracking-wider text-dim">
            <span>{t("Jour")}</span><span className="text-right">#{a}</span><span>#{b}</span>
          </div>
          <ul className="space-y-1.5">
            {(() => {
              const max = Math.max(1, ...d.days!.flatMap((x) => [x.a, x.b]));
              return d.days!.map((day) => (
                <li key={day.day} className="grid grid-cols-[2.5rem_1fr_1fr] items-center gap-2" title={day.status}>
                  <span className="text-xs font-semibold text-dim">{day.name}</span>
                  <span className="flex items-center justify-end gap-2">
                    <span className={`num text-xs ${day.a > day.b ? "font-semibold text-ink" : "text-dim"}`}>{formatPower(day.a)}</span>
                    <span className="h-2 w-1/2 rounded-l-full bg-line/60" aria-hidden><span className="ml-auto block h-2 rounded-l-full bg-series-a" style={{ width: `${(day.a / max) * 100}%` }} /></span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-1/2 rounded-r-full bg-line/60" aria-hidden><span className="block h-2 rounded-r-full bg-series-b" style={{ width: `${(day.b / max) * 100}%` }} /></span>
                    <span className={`num text-xs ${day.b > day.a ? "font-semibold text-ink" : "text-dim"}`}>{formatPower(day.b)}</span>
                  </span>
                </li>
              ));
            })()}
          </ul>
        </div>
      )}
      {d.daysLocked && !premium && (
        <p className="rounded-lg border border-gold/30 bg-gold-soft px-3 py-2 text-xs">
          {t("Scores jour par jour :")} <Link href="/account" className="font-semibold text-gold hover:underline">{t("fonction Premium")}</Link>.
        </p>
      )}
      <div className="flex gap-4 text-xs">
        <Link href={`/kingdoms/${a}`} className="text-gold hover:underline">{t("Royaume #{id}", { id: a })}</Link>
        <Link href={`/kingdoms/${b}`} className="text-gold hover:underline">{t("Royaume #{id}", { id: b })}</Link>
        <Link href={`/kvk/predict?a=${a}&b=${b}`} className="ml-auto text-gold hover:underline">{premium ? t("Simulateur") : t("Simulateur (Premium)")} →</Link>
      </div>
    </div>
  );
}

/**
 * Tableau KvK interactif : filtre par royaume, tris, scores rafraîchis chaque
 * minute, détail en direct d'un match au clic.
 */
export function KvkBoard({ rows: initial, premium, pinMine = true }: { rows: KvkRow[]; premium: boolean; pinMine?: boolean }) {
  const [rows, setRows] = useState(initial);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("default");
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [lastPoll, setLastPoll] = useState<Date | null>(null);
  const t = useT();
  const { tag } = useLocale();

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
    const timer = setInterval(poll, POLL_MS);
    return () => clearInterval(timer);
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

  const mine = useMyKingdom();
  const myRow = mine ? rows.find((r) => r.a === mine || r.b === mine) : undefined;
  const typed = Number(query.replace(/\D/g, ""));

  const card = (r: KvkRow, opts: { pinned?: boolean } = {}) => {
    const isOpen = opts.pinned || open === r.id;
    // Pronostic tant que le match n'est pas joué (ou s'il a été figé avant) ; après coup, la part réelle des points de préparation.
    const showProb = r.prob != null && (r.frozen || r.winner == null);
    const prepTotal = r.scoreA != null && r.scoreB != null ? r.scoreA + r.scoreB : 0;
    const pa = showProb ? Math.round(r.prob! * 100) : prepTotal > 0 ? Math.round((r.scoreA! / prepTotal) * 100) : null;
    const caption = showProb ? t("chances de victoire") : t("part des points de prépa");
    const prepLeader = r.prepWinner ?? (r.scoreA != null && r.scoreB != null && r.scoreA !== r.scoreB ? (r.scoreA > r.scoreB ? r.a : r.b) : null);
    const outcome = outcomeLabel(r, t);
    const right = r.frozen && r.prob != null && r.winner != null ? (r.prob >= 0.5) === (r.winner === r.a) : null;
    const isMine = mine != null && (r.a === mine || r.b === mine);
    return (
      <div
        key={r.id}
        className={`tile overflow-hidden p-0 ${isOpen && !opts.pinned ? "md:col-span-2" : ""} ${isOpen || isMine ? "border-gold/50" : ""} ${opts.pinned ? "shadow-[0_0_40px_-16px_var(--gold)]" : ""}`}
      >
        <button onClick={() => !opts.pinned && setOpen(isOpen ? null : r.id)} className={`block w-full p-4 text-left ${opts.pinned ? "cursor-default" : "hover:bg-white/[0.02]"}`} aria-expanded={isOpen}>
          <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3">
            <Side id={r.a} pct={pa} power={r.powerA} won={r.winner === r.a} mine={mine === r.a} align="left" />
            <span className="mt-1 flex flex-col items-center">
              <span className="font-[family-name:var(--font-display)] text-sm font-bold text-dim">VS</span>
              <span className="mt-3 hidden max-w-[6.5rem] text-center text-[10px] leading-tight text-dim sm:block">{caption}</span>
            </span>
            <Side id={r.b} pct={pa != null ? 100 - pa : null} power={r.powerB} won={r.winner === r.b} mine={mine === r.b} align="right" />
          </div>
          <div className="mt-3 flex h-2 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={pa != null ? `${caption} : #${r.a} ${pa} %, #${r.b} ${100 - pa} %` : t("Pronostic indisponible")}>
            {pa != null ? (
              <>
                <div className="rounded-l-full bg-series-a" style={{ width: `${pa}%` }} />
                <div className="flex-1 rounded-r-full bg-series-b" />
              </>
            ) : <div className="flex-1 bg-line" />}
          </div>
          {r.scoreA != null && r.scoreB != null && (
            <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-sm">
              <span className={`num flex items-center gap-1 ${prepLeader === r.a ? "font-semibold text-ink" : "text-dim"}`}>
                {formatPower(r.scoreA)}{prepLeader === r.a && <span className="text-gold" aria-label={t("gagne la préparation")}>{Glyph.crown("h-3 w-3")}</span>}
              </span>
              <span className="text-[10px] uppercase tracking-[0.16em] text-dim">{t("préparation")}</span>
              <span className={`num flex items-center justify-end gap-1 ${prepLeader === r.b ? "font-semibold text-ink" : "text-dim"}`}>
                {prepLeader === r.b && <span className="text-gold" aria-label={t("gagne la préparation")}>{Glyph.crown("h-3 w-3")}</span>}{formatPower(r.scoreB)}
              </span>
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
            {outcome ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 font-semibold text-gold">{Glyph.swords("h-3 w-3")}{outcome}</span>
            ) : (
              <span className="rounded-full border border-line px-2 py-0.5 text-dim">{r.prob == null ? t("données insuffisantes") : r.frozen ? t("pronostic figé") : t("pronostic en direct")}</span>
            )}
            {right === true && <span className="rounded-full border border-good/40 bg-good/10 px-2 py-0.5 font-semibold text-good">{t("✓ pronostic juste")}</span>}
            {right === false && <span className="rounded-full border border-line px-2 py-0.5 text-dim">{t("✗ surprise")}</span>}
            {!opts.pinned && <span className="ml-auto text-dim">{isOpen ? t("Masquer ▴") : t("Détail ▾")}</span>}
          </div>
        </button>
        {isOpen && <div className="px-4 pb-4"><MatchDetail id={r.id} a={r.a} b={r.b} premium={premium} onScores={onScores} /></div>}
      </div>
    );
  };

  return (
    <div>
      {pinMine && myRow && (
        <section aria-label={t("Ton affiche")} className="mb-6">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">{t("★ Ton affiche · royaume #{id}", { id: mine ?? "" })}</h3>
            <button onClick={() => setMyKingdom(null)} className="text-[11px] text-dim hover:text-ink">{t("Oublier mon royaume")}</button>
          </div>
          {card(myRow, { pinned: true })}
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE);
          }}
          inputMode="numeric"
          placeholder={t("Filtrer : n° de royaume")}
          aria-label={t("Filtrer par royaume")}
          className="h-9 w-48 rounded-lg border border-line bg-bg/70 px-3 text-sm placeholder:text-dim focus:border-gold focus:outline-none"
        />
        {typed > 0 && typed !== mine && rows.some((r) => r.a === typed || r.b === typed) && (
          <button onClick={() => setMyKingdom(typed)} className="h-9 rounded-lg border border-gold/50 px-3 text-xs font-semibold text-gold hover:bg-gold/10">
            {t("★ C'est mon royaume")}
          </button>
        )}
        <div className="flex flex-wrap gap-1">
          {Object.entries(SORTS).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setSort(k as keyof typeof SORTS)}
              className={`rounded-lg border px-3 py-1.5 text-xs ${sort === k ? "border-gold bg-gold-soft text-gold" : "border-line text-dim hover:text-ink"}`}
            >
              {t(label)}
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-dim">
          {shown.length > 1 ? t("{n} affiches", { n: shown.length }) : t("{n} affiche", { n: shown.length })}{lastPoll && ` · ${t("scores vérifiés à {time}", { time: lastPoll.toLocaleTimeString(tag, { hour: "2-digit", minute: "2-digit" }) })}`}
        </span>
      </div>

      {!mine && !query && (
        <p className="mb-4 rounded-xl border border-dashed border-gold/30 bg-gold/[0.04] px-4 py-3 text-sm text-dim">
          {t("Tape ton n° de royaume puis « ★ C'est mon royaume » : ton affiche restera épinglée en haut de la page.")}
        </p>
      )}

      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-dim">{t("Aucune affiche pour ce royaume.")}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">{shown.slice(0, limit).map((r) => card(r))}</div>
      )}
      {shown.length > limit && (
        <button onClick={() => setLimit((l) => l + PAGE)} className="mt-4 w-full rounded-lg border border-line py-2 text-sm text-dim hover:text-ink">
          {t("Afficher plus ({n} restantes)", { n: shown.length - limit })}
        </button>
      )}
    </div>
  );
}
