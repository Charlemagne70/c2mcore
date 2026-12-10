import { MightPulseClient, mightpulseConfigFromEnv } from "@/lib/sources/mightpulse";

const g = globalThis as unknown as { mpClient?: MightPulseClient | null };

/** Client partagé par le process (le throttle doit être commun). */
export function getMightPulse(): MightPulseClient | null {
  if (g.mpClient === undefined) {
    const cfg = mightpulseConfigFromEnv();
    g.mpClient = cfg ? new MightPulseClient(cfg) : null;
  }
  return g.mpClient;
}

export const SYNC = {
  /** Âge au-delà duquel une fiche est rafraîchie quand quelqu'un la consulte. */
  staleMs: (Number(process.env.REFRESH_STALE_HOURS) || 24) * 3600_000,
  /** Requêtes du jour gardées pour les consultations (jamais consommées par la synchro planifiée). */
  onDemandReserve: Number(process.env.ON_DEMAND_RESERVE) || 6000,
  /** Heure UTC de la synchro quotidienne. */
  dailyHourUtc: Number(process.env.DAILY_SYNC_HOUR_UTC ?? 3),
};
