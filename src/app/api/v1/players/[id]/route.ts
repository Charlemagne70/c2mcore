import { apiRoute, fail, ok } from "@/lib/api";
import { getPlayerFull } from "@/lib/queries";
import { within } from "@/lib/sync/budget";
import { ensureFreshPlayer } from "@/lib/sync/refresh";

/**
 * Fiche joueur fusionnée. Si elle a plus de 24 h, elle est d'abord remise à
 * jour (MightPulse, puis Jeabslist en secours) ; `?refresh=0` l'évite.
 */
export const GET = apiRoute(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^\d{1,12}$/.test(id)) return fail("bad_request", 400, "Governor ID numérique attendu");
  const refresh = new URL(req.url).searchParams.get("refresh") === "0" ? "skipped" : await within(ensureFreshPlayer(id), 20_000, "pending");
  const p = await getPlayerFull(id);
  if (!p) return fail("not_found", 404);
  const { snapshots, heroes, ...player } = p;
  return ok({
    refresh,
    sources: [...new Set(snapshots.map((s) => s.source))],
    player,
    heroes: heroes.map(({ hero, ...h }) => ({ ...h, name: hero.name, rarity: hero.rarity, iconUrl: hero.iconUrl })),
    history: snapshots.map((s) => ({ at: s.capturedAt, power: s.power, kills: s.kills, kingdom: s.kingdomId, source: s.source })),
  });
});
