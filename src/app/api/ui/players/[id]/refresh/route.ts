import { prisma } from "@/lib/db";
import { within } from "@/lib/sync/budget";
import { ensureFreshPlayer, LIVE_STALE_MS, type RefreshOutcome } from "@/lib/sync/refresh";
import { uiRoute } from "@/lib/ui-api";

/**
 * Mise à jour en direct d'une fiche ouverte par un visiteur : relue chez la
 * source si elle date de plus de 10 min (un seul appel même à plusieurs visiteurs).
 */
export const POST = uiRoute(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^\d{1,12}$/.test(id)) return { ok: false, error: "bad_request" };
  const outcome = await within(ensureFreshPlayer(id, { staleMs: LIVE_STALE_MS, waitSeconds: 15 }), 25_000, "pending" as RefreshOutcome);
  const p = await prisma.player.findUnique({ where: { id }, select: { refreshedAt: true } });
  return { ok: true, outcome, refreshedAt: p?.refreshedAt ?? null };
});
