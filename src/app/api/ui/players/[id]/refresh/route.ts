import { prisma } from "@/lib/db";
import { within } from "@/lib/sync/budget";
import { getJeabslist } from "@/lib/sync/client";
import { ensureHeroGear, type GearStatus } from "@/lib/sync/jeabslist-gear";
import { ensureFreshPlayer, LIVE_STALE_MS, type RefreshOutcome } from "@/lib/sync/refresh";
import { uiRoute } from "@/lib/ui-api";

/**
 * Mise à jour en direct d'une fiche ouverte par un visiteur : relue si elle
 * date de plus d'1 h (un seul appel même à plusieurs visiteurs), puis
 * vérification de l'équipement des héros, relu dans le jeu s'il manque.
 */
export const POST = uiRoute(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^\d{1,12}$/.test(id)) return { ok: false, error: "bad_request" };
  const outcome = await within(ensureFreshPlayer(id, { staleMs: LIVE_STALE_MS, waitSeconds: 15 }), 20_000, "pending" as RefreshOutcome);
  const gear =
    outcome === "not_found" || outcome === "disabled"
      ? null
      : await within(ensureHeroGear(getJeabslist(), id), 10_000, { status: "unavailable" as GearStatus, heroes: 0, equipped: 0, fetched: false, gov: { status: "unavailable" as GearStatus, pieces: 0, charms: 0 } });
  const p = await prisma.player.findUnique({ where: { id }, select: { refreshedAt: true } });
  return { ok: true, outcome, refreshedAt: p?.refreshedAt ?? null, gear };
});
