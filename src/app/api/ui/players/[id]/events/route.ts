import { within } from "@/lib/sync/budget";
import { getJeabslist } from "@/lib/sync/client";
import { ensureEventScores, ensurePrep } from "@/lib/sync/player-events";
import { uiRoute } from "@/lib/ui-api";

/** Onglet « Événements » d'une fiche ouverte : note de préparation et scores relus s'ils ont plus de 24 h. */
export const POST = uiRoute(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^\d{1,12}$/.test(id)) return { ok: false, error: "bad_request" };
  const jl = getJeabslist();
  const [prep, events] = await Promise.all([within(ensurePrep(jl, id), 10_000, false), within(ensureEventScores(jl, id), 10_000, false)]);
  return { ok: true, fetched: prep || events };
});
