import { ELO_START, expectedScore, type EloRating } from "./elo";

/**
 * Modèle de prédiction KvK.
 *
 * 1. Puissance projetée : on prend la meilleure mesure disponible
 *    (top 100 > puissance active > puissance totale), projetée à la date du
 *    combat avec la croissance des 7 derniers jours.
 * 2. Probabilité « puissance » : P = A^k / (A^k + B^k). k règle à quel point un
 *    écart de puissance est décisif (k = 3 : 20 % de puissance en plus ≈ 63 %).
 * 3. Probabilité « Elo » : historique des KvK, qui capture coordination et
 *    activité que la puissance brute ne montre pas.
 * 4. Mélange : le poids de l'Elo grandit avec le nombre de KvK joués (max 40 %).
 */

export interface KingdomStrength {
  kingdomId: number;
  totalPower: number;
  activePower?: number | null;
  top100Power?: number | null;
  /** Croissance relative de la puissance sur 7 jours (0.05 = +5 %). */
  growth7d?: number | null;
  elo?: EloRating | null;
}

export type PowerBasis = "top100" | "active" | "total";

export interface KvkPrediction {
  probA: number;
  probB: number;
  favorite: number | null;
  basis: PowerBasis;
  projectedPowerA: number;
  projectedPowerB: number;
  powerProbA: number;
  eloProbA: number;
  eloWeight: number;
  confidence: "faible" | "moyenne" | "élevée";
}

export const POWER_EXPONENT = 3;
export const MAX_ELO_WEIGHT = 0.4;
export const GAMES_FOR_FULL_ELO = 10;

function pickBasis(a: KingdomStrength, b: KingdomStrength): PowerBasis {
  if (a.top100Power && b.top100Power) return "top100";
  if (a.activePower && b.activePower) return "active";
  return "total";
}

function powerFor(s: KingdomStrength, basis: PowerBasis): number {
  if (basis === "top100") return s.top100Power ?? 0;
  if (basis === "active") return s.activePower ?? 0;
  return s.totalPower;
}

export function projectPower(power: number, growth7d: number | null | undefined, daysAhead: number) {
  if (!growth7d || daysAhead <= 0) return power;
  // Croissance bornée pour éviter qu'un import ponctuel n'explose la projection.
  const g = Math.max(-0.5, Math.min(0.5, growth7d));
  return power * (1 + g) ** (daysAhead / 7);
}

export function powerProbability(powerA: number, powerB: number, k = POWER_EXPONENT): number {
  if (powerA <= 0 && powerB <= 0) return 0.5;
  if (powerB <= 0) return 1;
  if (powerA <= 0) return 0;
  return 1 / (1 + (powerB / powerA) ** k);
}

export function predictKvk(
  a: KingdomStrength,
  b: KingdomStrength,
  opts: { daysAhead?: number } = {},
): KvkPrediction {
  const basis = pickBasis(a, b);
  const daysAhead = opts.daysAhead ?? 0;
  const projectedPowerA = projectPower(powerFor(a, basis), a.growth7d, daysAhead);
  const projectedPowerB = projectPower(powerFor(b, basis), b.growth7d, daysAhead);

  const powerProbA = powerProbability(projectedPowerA, projectedPowerB);

  const eloA = a.elo ?? { rating: ELO_START, games: 0 };
  const eloB = b.elo ?? { rating: ELO_START, games: 0 };
  const eloProbA = expectedScore(eloA.rating, eloB.rating);
  const games = Math.min(eloA.games, eloB.games);
  const eloWeight = MAX_ELO_WEIGHT * Math.min(1, games / GAMES_FOR_FULL_ELO);

  const probA = (1 - eloWeight) * powerProbA + eloWeight * eloProbA;
  const margin = Math.abs(probA - 0.5);
  const confidence = margin >= 0.3 ? "élevée" : margin >= 0.12 ? "moyenne" : "faible";

  return {
    probA,
    probB: 1 - probA,
    favorite: margin < 0.02 ? null : probA > 0.5 ? a.kingdomId : b.kingdomId,
    basis,
    projectedPowerA,
    projectedPowerB,
    powerProbA,
    eloProbA,
    eloWeight,
    confidence,
  };
}

/** Score de Brier (0 = parfait, 0.25 = pile ou face) pour suivre la qualité du modèle. */
export function brierScore(results: { predictedProbA: number; aWon: boolean }[]): number | null {
  if (results.length === 0) return null;
  const sum = results.reduce((acc, r) => acc + (r.predictedProbA - (r.aWon ? 1 : 0)) ** 2, 0);
  return sum / results.length;
}
