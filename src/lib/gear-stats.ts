/**
 * Statistiques estimées de l'équipement du gouverneur et des talismans, d'après
 * les tables communautaires (kingshot.net, kingshotguide.org : concordantes).
 * Le jeu ne les publie pas : affichées comme estimation.
 */

/** Attaque et défense (%) d'une pièce, pour sa troupe, par niveau 1..58 (58 = Rouge T6 3★). */
const GOV_AD = [
  0, 9.35, 12.75, 17, 21.25, 25.5, 29.75, 34, 36.89, 39.78, 42.67, 45.56, 48.45, 51.34, 54.23,
  56.78, 59.33, 61.88, 64.43, 66.98, 69.53, 72.08, 74.63, 77.18, 79.73, 82.28, 84.83, 87.38, 89.93, 92.48, 95,
  97.5, 100, 102.5, 105, 107.5, 110, 112.5, 115, 117.5, 120, 122.5, 125,
  127.75, 130.5, 133.25, 136, 138.75, 141.5, 144.25, 147, 150, 153, 156, 159, 162, 165, 168, 171,
];

/** Bonus d'ensemble (%) par niveau de pièce : défense (3 pièces) et attaque (6 pièces). */
const GOV_SET = [
  0, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5, 5, 5, 6, 6, 6, 6,
  7, 7, 7, 7, 8, 8, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10,
  12, 12, 12, 12, 14, 14, 14, 14, 16.5, 16.5, 16.5, 16.5,
  19.5, 19.5, 19.5, 19.5, 23, 23, 23, 23, 26.5, 26.5, 26.5, 26.5, 30, 30, 30, 30,
];

/** Bonus cumulé (%) d'un talisman par niveau 1..22. */
const CHARM = [0, 9, 12, 16, 19, 25, 30, 35, 40, 45, 50, 55, 59, 63, 67, 71, 75, 79, 83, 87, 91, 95, 99];

export const TROOPS = ["Infanterie", "Cavalerie", "Archers"] as const;
export type Troop = (typeof TROOPS)[number];

/** Troupe renforcée par chaque emplacement du gouverneur. */
const SLOT_TROOP: Record<string, Troop> = {
  HELMET: "Cavalerie", CHARM: "Cavalerie",
  CHEST: "Infanterie", LEGS: "Infanterie",
  ACCESSORY: "Archers", WEAPON: "Archers",
};
const CHARM_TROOP: Record<number, Troop> = { 1: "Infanterie", 2: "Cavalerie", 3: "Archers" };

const clampLevel = (n: number, max: number) => Math.max(0, Math.min(max, Math.round(n)));

export const govPieceStat = (level: number) => GOV_AD[clampLevel(level, 58)] ?? 0;
export const charmStat = (level: number) => CHARM[clampLevel(level, 22)] ?? 0;
export const slotTroop = (slot: string): Troop | null => SLOT_TROOP[slot.toUpperCase()] ?? null;

export interface GovStats {
  byTroop: Record<Troop, { attackDefense: number; charms: number; pieces: number }>;
  /** Bonus d'ensemble : défense (3e meilleure pièce), attaque (pièce la plus faible, 6 pièces). */
  setDefense: number;
  setAttack: number;
}

/** Totaux par troupe pour l'équipement du gouverneur et ses talismans. */
export function govGearStats(gear: { slot: string; level: number; charms: number[] }[]): GovStats {
  const byTroop = Object.fromEntries(TROOPS.map((t) => [t, { attackDefense: 0, charms: 0, pieces: 0 }])) as GovStats["byTroop"];
  for (const g of gear) {
    const t = slotTroop(g.slot);
    if (t) {
      byTroop[t].attackDefense += govPieceStat(g.level);
      byTroop[t].pieces++;
    }
    for (const code of g.charms) {
      const troop = CHARM_TROOP[Math.floor(code / 100)];
      if (troop && code % 100 > 0) byTroop[troop].charms += charmStat(code % 100);
    }
  }
  const levels = gear.filter((g) => slotTroop(g.slot)).map((g) => clampLevel(g.level, 58)).sort((a, b) => b - a);
  while (levels.length < 6) levels.push(0);
  return { byTroop, setDefense: GOV_SET[levels[2]] ?? 0, setAttack: GOV_SET[levels[5]] ?? 0 };
}

/** « +107,5 % » */
export const pct = (v: number, tag = "fr-FR") => `+${v.toLocaleString(tag, { maximumFractionDigits: 2 })} %`;
