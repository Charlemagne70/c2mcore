import { within } from "@/lib/sync/budget";
import { getJeabslist } from "@/lib/sync/client";
import { ensureIsland, type IslandStatus } from "@/lib/sync/jeabslist-island";
import { uiRoute } from "@/lib/ui-api";

/** Île d'une fiche ouverte : relue dans le jeu si elle a plus de 24 h. */
export const POST = uiRoute(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^\d{1,12}$/.test(id)) return { ok: false, error: "bad_request" };
  const r = await within(ensureIsland(getJeabslist(), id), 12_000, { status: "unavailable" as IslandStatus, fetched: false });
  return { ok: true, ...r };
});
