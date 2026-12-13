import { msg } from "@/i18n/translate";
/**
 * Note de préparation KvK, scores aux événements spéciaux et bilan des
 * combats d'un joueur : lecture tolérante des réponses de la source, telles
 * qu'enregistrées en JSON sur la fiche.
 */

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/* ── Note de préparation KvK ─────────────────────────────────────────── */

export const PREP_TIERS: Record<string, { label: string; tone: string }> = {
  bronze: { label: msg("Bronze"), tone: "text-amber-600" },
  silver: { label: msg("Argent"), tone: "text-slate-300" },
  gold: { label: msg("Or"), tone: "text-gold" },
  platinum: { label: msg("Platine"), tone: "text-cyan-300" },
  diamond: { label: msg("Diamant"), tone: "text-sky-300" },
  master: { label: msg("Maître"), tone: "text-fuchsia-300" },
  legend: { label: msg("Légende"), tone: "text-rose-300" },
};
export const tierLabel = (t: string | null) => (t ? (PREP_TIERS[t]?.label ?? t.charAt(0).toUpperCase() + t.slice(1)) : null);
export const tierTone = (t: string | null) => (t ? (PREP_TIERS[t]?.tone ?? "text-ink") : "text-dim");

const BADGES: Record<string, string> = {
  all_days: msg("Présent les 5 jours"),
};
export const badgeLabel = (b: string) => BADGES[b] ?? b.replace(/_/g, " ");

export interface PrepRating {
  rating: number;
  tier: string | null;
  nextTier: string | null;
  toNext: number | null;
  seasons: number | null;
  missed: number | null;
  provisional: boolean;
  topPct: number | null;
  kingdom: { kid: number; rank: number; of: number } | null;
  alliance: { abbr: string | null; rank: number; of: number } | null;
  badges: string[];
}

export interface PrepDay {
  day: number;
  rank: number | null;
  score: number | null;
}

export interface PrepSeason {
  season: number;
  kid: number | null;
  oppKid: number | null;
  perf: number | null;
  tier: string | null;
  missed: boolean;
  points: number | null;
  kingdomRank: number | null;
  kingdomRows: number | null;
  days: number | null;
  daysCaptured: number | null;
  /** Classement général de la préparation (tous les jours cumulés). */
  overall: { rank: number | null; score: number | null } | null;
  daily: PrepDay[];
}

export interface PrepData {
  rating: PrepRating | null;
  seasons: PrepSeason[];
}

export function readPrep(raw: unknown): PrepData {
  const d = obj(raw);
  const r = obj(d.rating);
  const rating = num(r.rating);
  const k = obj(r.kingdom);
  const a = obj(r.alliance);
  const scores = arr(d.scores).map(obj);
  const seasons = arr(d.seasons)
    .map(obj)
    .flatMap((s): PrepSeason[] => {
      const season = num(s.season);
      if (season == null) return [];
      const mine = scores.filter((x) => num(x.season) === season);
      const overall = mine.find((x) => num(x.rtype) === 11);
      const daily = mine
        .filter((x) => num(x.rtype) !== 11 && (num(x.day) ?? 0) > 0)
        .map((x) => ({ day: num(x.day)!, rank: num(x.rank), score: num(x.score) }))
        .sort((x, y) => x.day - y.day);
      return [{
        season,
        kid: num(s.kid),
        oppKid: num(s.opp_kid) ?? num(mine[0]?.opponent_kid),
        perf: num(s.perf),
        tier: str(s.tier),
        missed: s.missed === true,
        points: num(s.points),
        kingdomRank: num(s.kingdom_rank),
        kingdomRows: num(s.kingdom_rows),
        days: num(s.days),
        daysCaptured: num(s.days_captured),
        overall: overall ? { rank: num(overall.rank), score: num(overall.score) } : null,
        daily,
      }];
    })
    .sort((x, y) => y.season - x.season);
  return {
    rating:
      rating == null
        ? null
        : {
            rating,
            tier: str(r.tier),
            nextTier: str(r.next_tier),
            toNext: num(r.to_next),
            seasons: num(r.seasons),
            missed: num(r.missed),
            provisional: r.provisional === true,
            topPct: num(r.top_pct),
            kingdom: num(k.rank) != null && num(k.of) != null ? { kid: num(k.kid) ?? 0, rank: num(k.rank)!, of: num(k.of)! } : null,
            alliance: num(a.rank) != null && num(a.of) != null ? { abbr: str(a.abbr), rank: num(a.rank)!, of: num(a.of)! } : null,
            badges: arr(r.badges).flatMap((b) => (typeof b === "string" ? [b] : [])),
          },
    seasons,
  };
}

/** Ne garde que l'utile de la réponse (les règles d'événements annexes, volumineuses, sont communes à tous). */
export function compactPrep(raw: unknown): unknown {
  const d = obj(raw);
  return { rating: d.rating ?? null, seasons: arr(d.seasons), scores: arr(d.scores) };
}

/* ── Événements spéciaux ─────────────────────────────────────────────── */

export interface EventRun {
  eventId: number;
  name: string;
  startAt: Date | null;
  endAt: Date | null;
  /** Dernier relevé du classement (rang et score les plus récents). */
  rank: number | null;
  score: number | null;
  /** Meilleur rang relevé pendant l'événement. */
  bestRank: number | null;
  /** Nombre de jours de classement relevés. */
  days: number;
}

/** Regroupe les relevés quotidiens par édition d'événement, de la plus récente à la plus ancienne. */
export function readEventRuns(raw: unknown): EventRun[] {
  const runs = new Map<string, { eventId: number; name: string; start: number | null; end: number | null; rows: { day: number; rank: number | null; score: number | null }[] }>();
  for (const s of arr(obj(raw).scores ?? raw).map(obj)) {
    const eventId = num(s.event_id);
    if (eventId == null) continue;
    const start = num(s.start_ts);
    const key = `${eventId}:${start ?? ""}`;
    let run = runs.get(key);
    if (!run) {
      run = { eventId, name: str(s.name) ?? `Événement ${eventId}`, start, end: num(s.end_ts), rows: [] };
      runs.set(key, run);
    }
    run.rows.push({ day: num(s.snapshot_day) ?? num(s.captured_at) ?? 0, rank: num(s.rank), score: num(s.score) });
  }
  return [...runs.values()]
    .map((r) => {
      const last = [...r.rows].sort((x, y) => y.day - x.day)[0];
      const ranks = r.rows.flatMap((x) => (x.rank != null && x.rank > 0 ? [x.rank] : []));
      return {
        eventId: r.eventId,
        name: r.name,
        startAt: r.start ? new Date(r.start * 1000) : null,
        endAt: r.end ? new Date(r.end * 1000) : null,
        rank: last?.rank ?? null,
        score: last?.score ?? null,
        bestRank: ranks.length ? Math.min(...ranks) : null,
        days: new Set(r.rows.map((x) => x.day)).size,
      };
    })
    .sort((x, y) => (y.startAt?.getTime() ?? 0) - (x.startAt?.getTime() ?? 0));
}

/* ── Bilan des combats ───────────────────────────────────────────────── */

export const BATTLE_FIELDS = [
  ["battle_victories", msg("Victoires")],
  ["battle_defeats", msg("Défaites")],
  ["attack_victories", msg("Attaques gagnées")],
  ["attack_defeats", msg("Attaques perdues")],
  ["defense_victories", msg("Défenses réussies")],
  ["defense_defeats", msg("Défenses perdues")],
  ["city_defense_defeats", msg("Ville tombée")],
  ["kills", msg("Troupes éliminées")],
  ["units_lost", msg("Troupes perdues")],
  ["scouts", msg("Reconnaissances")],
] as const;

/**
 * Bilan des combats enregistrable : null si la source n'en sait rien (tout à
 * zéro hors kills, que la fiche affiche déjà).
 */
export function readBattleRecord(raw: unknown): Record<string, number> | null {
  const d = obj(raw);
  const out: Record<string, number> = {};
  for (const [k] of BATTLE_FIELDS) {
    const v = num(d[k]);
    if (v != null && v >= 0) out[k] = v;
  }
  return Object.entries(out).some(([k, v]) => k !== "kills" && v > 0) ? out : null;
}
