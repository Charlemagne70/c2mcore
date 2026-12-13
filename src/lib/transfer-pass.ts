/**
 * Passes de transfert nécessaires, estimées comme le jeu : rapport entre le
 * Transfer Score du joueur et la note du groupe de destination. Sous 50 %,
 * chaque tranche de 5 % ajoute 1 passe ; au-delà les paliers grandissent,
 * jusqu'à 50 passes quand le score atteint la note. Barème communautaire
 * (non publié par le jeu) : l'écran de transfert donne le chiffre exact.
 */
const STEPS: [number, number][] = [
  [0, 1], [5, 2], [10, 3], [15, 4], [20, 5], [25, 6], [30, 7], [35, 8], [40, 9], [45, 10],
  [50, 12], [55, 14], [60, 16], [65, 18], [70, 20], [75, 25], [80, 30], [85, 35], [90, 40], [95, 45], [100, 50],
];

/** Passes pour un rapport score / note en pourcentage (palier atteint, borne basse incluse). */
export function passesForRatio(pct: number): number {
  let passes = 1;
  for (const [from, n] of STEPS) if (pct >= from) passes = n;
  return passes;
}

/** Estimation complète, ou null si le score ou la note manque. */
export function transferPasses(score: number | bigint | null | undefined, rating: number | null | undefined) {
  const s = score == null ? null : Number(score);
  if (!s || s <= 0 || !rating || rating <= 0) return null;
  const pct = (s / rating) * 100;
  return { pct, passes: passesForRatio(pct) };
}
