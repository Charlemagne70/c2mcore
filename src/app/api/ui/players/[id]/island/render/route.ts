import { within } from "@/lib/sync/budget";
import { getJeabslist } from "@/lib/sync/client";
import { ensureIslandRender, type RenderState } from "@/lib/sync/jeabslist-island";
import { uiRoute } from "@/lib/ui-api";

/** Image à jour de l'île (rendu ~20 s) : à rappeler tant que status = "rendering". */
export const POST = uiRoute(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^\d{1,12}$/.test(id)) return { ok: false, error: "bad_request" };
  const r = await within(ensureIslandRender(getJeabslist(), id), 15_000, { status: "rendering", retryAfter: 10 } as RenderState);
  return { ok: true, ...r };
});
