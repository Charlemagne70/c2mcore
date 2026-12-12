/**
 * Fusionne les transferts successifs d'un même joueur détectés à moins de
 * `windowMs` d'intervalle (va-et-vient de détection : 905 → 852 → 905 en
 * quelques minutes) en un seul mouvement net ; un aller-retour complet disparaît.
 * Entrée et sortie triées du plus récent au plus ancien.
 */
export function netTransfers<T extends { playerId: string; fromKingdomId: number; toKingdomId: number; detectedAt: Date }>(
  rows: readonly T[],
  windowMs = 24 * 3600_000,
): T[] {
  const out: T[] = [];
  const open = new Map<string, number>(); // joueur → index (dans out) du mouvement en cours de fusion
  // Du plus ancien au plus récent, pour enchaîner from → to.
  for (const t of [...rows].sort((a, b) => a.detectedAt.getTime() - b.detectedAt.getTime())) {
    const i = open.get(t.playerId);
    const prev = i != null ? out[i] : undefined;
    if (prev && t.detectedAt.getTime() - prev.detectedAt.getTime() <= windowMs) {
      out[i!] = { ...t, fromKingdomId: prev.fromKingdomId };
    } else {
      open.set(t.playerId, out.push(t) - 1);
    }
  }
  return out.filter((t) => t.fromKingdomId !== t.toKingdomId).sort((a, b) => b.detectedAt.getTime() - a.detectedAt.getTime());
}
