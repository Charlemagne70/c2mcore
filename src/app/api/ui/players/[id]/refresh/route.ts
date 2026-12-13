import { canRefreshPlayer, getCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { within } from "@/lib/sync/budget";
import { getJeabslist } from "@/lib/sync/client";
import { ensureHeroGear, type GearStatus } from "@/lib/sync/jeabslist-gear";
import { ensureIsland, ensureIslandRender, type IslandStatus, type RenderState } from "@/lib/sync/jeabslist-island";
import { ensureEventScores, ensurePrep } from "@/lib/sync/player-events";
import { ensureStandings } from "@/lib/sync/standings";
import { ensureFreshPlayer, LIVE_STALE_MS, type RefreshOutcome } from "@/lib/sync/refresh";
import { uiRoute } from "@/lib/ui-api";

/** Relecture forcée (bouton « Mettre à jour ») : pas plus d'une fois toutes les 2 min par joueur. */
const FORCE_FLOOR_MS = 2 * 60_000;
/** Bouton : île et classements relus s'ils ont plus de 10 min, image de l'île re-rendue si elle a plus d'1 h. */
const FORCE_DATA_MS = 10 * 60_000;
const FORCE_RENDER_MS = 60 * 60_000;

/**
 * Mise à jour en direct de toute la fiche : profil (relu s'il date de plus
 * d'1 h), puis en parallèle équipement (héros, chef, troupes, apparences),
 * positions dans les classements, île et image de l'île, note de préparation
 * KvK et scores aux événements spéciaux.
 * `?force=1` : bouton « Mettre à jour », réservé à terme aux membres Premium.
 */
export const POST = uiRoute(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^\d{1,12}$/.test(id)) return { ok: false, error: "bad_request" };
  const force = new URL(req.url).searchParams.get("force") === "1";
  if (force && !canRefreshPlayer(await getCurrentUser())) return { ok: false, error: "premium" };

  const staleMs = force ? FORCE_FLOOR_MS : LIVE_STALE_MS;
  const outcome = await within(ensureFreshPlayer(id, { staleMs, waitSeconds: 15, liveFallback: true }), 20_000, "pending" as RefreshOutcome);
  if (outcome === "not_found" || outcome === "disabled") {
    const p = await prisma.player.findUnique({ where: { id }, select: { refreshedAt: true } });
    return { ok: true, outcome, refreshedAt: p?.refreshedAt ?? null, gear: null, standings: false, island: null, render: null, events: false };
  }

  const jl = getJeabslist();
  const dataMs = force ? FORCE_DATA_MS : undefined;
  const [gear, standings, islandAndRender, events] = await Promise.all([
    within(ensureHeroGear(jl, id, { force }), 10_000, {
      status: "unavailable" as GearStatus, heroes: 0, equipped: 0, fetched: false,
      gov: { status: "unavailable" as GearStatus, pieces: 0, charms: 0 },
    }),
    // Positions sur tous les classements (rangs mondiaux) : 24 h hors bouton.
    within(ensureStandings(jl, id, { staleMs: dataMs }), 8_000, false),
    // L'île d'abord (le rendu a besoin de la fiche de l'île), puis son image (~20 s : la page reprend la main).
    (async () => {
      const island = await within(ensureIsland(jl, id, { staleMs: dataMs }), 10_000, { status: "unavailable" as IslandStatus, fetched: false });
      const render =
        island.status === "ok"
          ? await within(ensureIslandRender(jl, id, { staleMs: force ? FORCE_RENDER_MS : undefined }), 6_000, { status: "rendering", retryAfter: 10 } as RenderState)
          : null;
      return { island, render };
    })(),
    // Note de préparation KvK et scores aux événements spéciaux.
    Promise.all([
      within(ensurePrep(jl, id, { staleMs: dataMs }), 8_000, false),
      within(ensureEventScores(jl, id, { staleMs: dataMs }), 8_000, false),
    ]).then(([a, b]) => a || b),
  ]);
  const p = await prisma.player.findUnique({ where: { id }, select: { refreshedAt: true } });
  return { ok: true, outcome, refreshedAt: p?.refreshedAt ?? null, gear, standings, ...islandAndRender, events };
});
