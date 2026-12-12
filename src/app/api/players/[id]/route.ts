import { getPlayerFull } from "@/lib/queries";
import { uiRoute } from "@/lib/ui-api";

/** Ancienne route de fiche joueur : limitée par IP comme les autres routes internes. */
export const GET = uiRoute(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^[\w-]{1,64}$/.test(id)) return { ok: false, error: "bad_request" };
  const p = await getPlayerFull(id);
  if (!p) return { ok: false, error: "not_found" };
  const { snapshots, ...player } = p;
  return {
    ok: true,
    player,
    history: snapshots.map((s) => ({ at: s.capturedAt, power: s.power, kills: s.kills, kingdom: s.kingdomId })),
  };
});
