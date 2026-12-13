import { canRefreshPlayer, getCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { within } from "@/lib/sync/budget";
import { getJeabslist } from "@/lib/sync/client";
import { ensureHeroGear, type GearStatus } from "@/lib/sync/jeabslist-gear";
import { ensureStandings } from "@/lib/sync/standings";
import { ensureFreshPlayer, LIVE_STALE_MS, type RefreshOutcome } from "@/lib/sync/refresh";
import { uiRoute } from "@/lib/ui-api";

/** Relecture forcée (bouton « Mettre à jour ») : pas plus d'une fois toutes les 2 min par joueur. */
const FORCE_FLOOR_MS = 2 * 60_000;

/**
 * Mise à jour en direct d'une fiche ouverte par un visiteur : relue si elle
 * date de plus d'1 h (un seul appel même à plusieurs visiteurs), puis
 * vérification de l'équipement (héros et chef), relu dans le jeu s'il manque.
 * `?force=1` : bouton « Mettre à jour », réservé à terme aux membres Premium.
 */
export const POST = uiRoute(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^\d{1,12}$/.test(id)) return { ok: false, error: "bad_request" };
  const force = new URL(req.url).searchParams.get("force") === "1";
  if (force && !canRefreshPlayer(await getCurrentUser())) return { ok: false, error: "premium" };

  const staleMs = force ? FORCE_FLOOR_MS : LIVE_STALE_MS;
  const outcome = await within(ensureFreshPlayer(id, { staleMs, waitSeconds: 15, liveFallback: true }), 20_000, "pending" as RefreshOutcome);
  const gear =
    outcome === "not_found" || outcome === "disabled"
      ? null
      : await within(ensureHeroGear(getJeabslist(), id, { force }), 10_000, {
          status: "unavailable" as GearStatus, heroes: 0, equipped: 0, fetched: false,
          gov: { status: "unavailable" as GearStatus, pieces: 0, charms: 0 },
        });
  // Positions sur tous les classements (rangs mondiaux) : au plus une fois par 24 h.
  const standings =
    outcome === "not_found" || outcome === "disabled" ? false : await within(ensureStandings(getJeabslist(), id), 6_000, false);
  const p = await prisma.player.findUnique({ where: { id }, select: { refreshedAt: true } });
  return { ok: true, outcome, refreshedAt: p?.refreshedAt ?? null, gear, standings };
});
