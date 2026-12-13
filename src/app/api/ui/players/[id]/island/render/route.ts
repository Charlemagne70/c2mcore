import { canRefreshPlayer, getCurrentUser } from "@/lib/auth/session";
import { within } from "@/lib/sync/budget";
import { getJeabslist } from "@/lib/sync/client";
import { ensureIslandRender, type RenderState } from "@/lib/sync/jeabslist-island";
import { uiRoute } from "@/lib/ui-api";

/** Bouton « Mettre à jour » : image re-rendue si elle a plus d'1 h (sinon 24 h). */
const FORCE_RENDER_MS = 60 * 60_000;

/** Image à jour de l'île (rendu ~20 s) : à rappeler tant que status = "rendering". */
export const POST = uiRoute(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^\d{1,12}$/.test(id)) return { ok: false, error: "bad_request" };
  const force = new URL(req.url).searchParams.get("force") === "1";
  if (force && !canRefreshPlayer(await getCurrentUser())) return { ok: false, error: "premium" };
  const r = await within(
    ensureIslandRender(getJeabslist(), id, { staleMs: force ? FORCE_RENDER_MS : undefined }),
    15_000,
    { status: "rendering", retryAfter: 10 } as RenderState,
  );
  return { ok: true, ...r };
});
