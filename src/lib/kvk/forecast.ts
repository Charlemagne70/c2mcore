import { predictKvk } from "./predict";

/**
 * Prévision du prochain KvK avant le tirage.
 *
 * Le tirage associe des royaumes d'âge proche (90 % des paires ouvertes à
 * moins de 40 jours d'écart) et de top 100 voisin. On ne peut pas deviner
 * l'adversaire exact (le vrai adversaire n'est 1er de la liste que ~3 % du
 * temps), mais on peut pondérer les candidats plausibles et en déduire une
 * chance de victoire moyenne.
 */

export interface ForecastKingdom {
  id: number;
  top100: number | null;
  power: number;
  opened: number | null;
  pct: number | null;
  elo: number | null;
  games: number;
}

export interface ForecastCandidate {
  id: number;
  /** Part de vraisemblance d'être tiré (somme = 1 sur la liste complète). */
  weight: number;
  /** Probabilité de victoire du royaume étudié contre ce candidat. */
  prob: number;
  ageDiffDays: number;
  powerRatio: number;
  top100: number;
  elo: number | null;
}

export interface Forecast {
  pool: number;
  expectedWin: number;
  /** Rang du royaume par top 100 dans sa tranche d'âge (1 = le plus fort). */
  rankInPool: number;
  /** Part des royaumes de la tranche contre lesquels on est favori. */
  beatShare: number;
  candidates: ForecastCandidate[];
  /** Toute la tranche d'âge, pour le nuage de points. */
  field: { id: number; top100: number; ageDiffDays: number; prob: number }[];
}

const DAY = 86_400_000;
export const AGE_WINDOW_DAYS = 40;
const AGE_SIGMA = 15;
// Écarts médians observés entre adversaires : 10 jours d'âge, 6 % de top 100.
const POWER_SIGMA = 0.1;

const strength = (k: ForecastKingdom) => ({
  kingdomId: k.id,
  totalPower: k.power,
  top100Power: k.top100,
  growth7d: k.pct,
  elo: k.elo != null ? { rating: k.elo, games: k.games } : null,
});

export function forecastNextKvk(me: ForecastKingdom, all: ForecastKingdom[], daysAhead = 0, limit = 12): Forecast | null {
  if (!me.top100 || me.opened == null) return null;
  const pool = all.filter(
    (k) => k.id !== me.id && k.top100 && k.opened != null && Math.abs(k.opened - me.opened!) <= AGE_WINDOW_DAYS * DAY,
  );
  if (pool.length === 0) return null;

  const scored = pool.map((k) => {
    const ageDiffDays = (k.opened! - me.opened!) / DAY;
    const lr = Math.log(k.top100! / me.top100!);
    const weight = Math.exp(-0.5 * (ageDiffDays / AGE_SIGMA) ** 2 - 0.5 * (lr / POWER_SIGMA) ** 2);
    const prob = predictKvk(strength(me), strength(k), { daysAhead }).probA;
    return { id: k.id, weight, prob, ageDiffDays, powerRatio: k.top100! / me.top100!, top100: k.top100!, elo: k.elo };
  });
  const total = scored.reduce((s, c) => s + c.weight, 0) || 1;
  for (const c of scored) c.weight /= total;

  const expectedWin = scored.reduce((s, c) => s + c.weight * c.prob, 0);
  const rankInPool = 1 + scored.filter((c) => c.top100 > me.top100!).length;
  return {
    pool: pool.length,
    expectedWin,
    rankInPool,
    beatShare: scored.filter((c) => c.prob > 0.5).length / scored.length,
    field: scored.map((c) => ({ id: c.id, top100: c.top100, ageDiffDays: c.ageDiffDays, prob: c.prob })),
    candidates: [...scored].sort((a, b) => b.weight - a.weight).slice(0, limit),
  };
}
