export interface KingdomObservation {
  kingdomId: number;
  capturedAt: Date;
}

export interface DetectedTransfer {
  fromKingdomId: number;
  toKingdomId: number;
  detectedAt: Date;
}

/**
 * Compare la dernière observation connue avec la nouvelle : un changement de
 * royaume est un transfert. Les observations plus anciennes que la dernière
 * connue (import en retard) ne déclenchent rien.
 */
export function detectTransfer(
  previous: KingdomObservation | null,
  next: KingdomObservation,
): DetectedTransfer | null {
  if (!previous) return null;
  if (next.capturedAt.getTime() < previous.capturedAt.getTime()) return null;
  if (previous.kingdomId === next.kingdomId) return null;
  return {
    fromKingdomId: previous.kingdomId,
    toKingdomId: next.kingdomId,
    detectedAt: next.capturedAt,
  };
}

/** Reconstruit tous les transferts d'un historique (utile pour un ré-import complet). */
export function transfersFromHistory(history: KingdomObservation[]): DetectedTransfer[] {
  const sorted = [...history].sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime());
  const out: DetectedTransfer[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const t = detectTransfer(sorted[i - 1], sorted[i]);
    if (t) out.push(t);
  }
  return out;
}
