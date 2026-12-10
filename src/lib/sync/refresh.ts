import { prisma } from "@/lib/db";
import { ingestPlayer } from "@/lib/ingest/ingest";
import { playerObservation } from "@/lib/ingest/schema";
import { envelopeToObservation } from "@/lib/sources/mightpulse-map";
import { MightPulseError } from "@/lib/sources/mightpulse";
import { getMightPulse, SYNC } from "./client";

export type RefreshOutcome =
  | "fresh" // déjà à jour, rien fait
  | "refreshed" // mis à jour pendant l'appel
  | "pending" // MightPulse met à jour en arrière-plan
  | "not_found"
  | "no_budget"
  | "disabled" // pas de clé configurée
  | "error";

// Évite deux rafraîchissements simultanés du même joueur (deux visiteurs).
const inflight = new Map<string, Promise<RefreshOutcome>>();

/**
 * Politique « 24 h sauf consultation » : appelé à l'ouverture d'une fiche ou
 * à la recherche d'un Governor ID. Ne coûte une requête que si la fiche a
 * plus de 24 h (ou n'existe pas encore), et jamais sous la réserve du jour.
 */
export async function ensureFreshPlayer(id: string, opts: { force?: boolean; waitSeconds?: number } = {}): Promise<RefreshOutcome> {
  if (!/^\d{1,12}$/.test(id)) return "not_found";
  const client = getMightPulse();
  if (!client) return "disabled";

  const existing = await prisma.player.findUnique({ where: { id }, select: { refreshedAt: true } });
  const age = existing?.refreshedAt ? Date.now() - existing.refreshedAt.getTime() : Infinity;
  if (!opts.force && age < SYNC.staleMs) return "fresh";

  const remaining = client.lastRate?.remainingDay;
  if (remaining != null && remaining <= 50) return "no_budget";

  const running = inflight.get(id);
  if (running) return running;
  const p = (async (): Promise<RefreshOutcome> => {
    try {
      const { data, status } = await client.player(id, { wait: opts.waitSeconds ?? 8, maxAge: 3600 });
      if (status === 202 || !data.player) return "pending";
      const obs = playerObservation.parse(envelopeToObservation(data));
      await ingestPlayer(obs, "MIGHTPULSE", { markRefreshed: true });
      return data.fresh ? "refreshed" : "pending";
    } catch (e) {
      if (e instanceof MightPulseError && e.status === 404) return "not_found";
      if (e instanceof MightPulseError && e.status === 429) return "no_budget";
      console.error("[refresh] joueur", id, e);
      return "error";
    } finally {
      inflight.delete(id);
    }
  })();
  inflight.set(id, p);
  return p;
}
