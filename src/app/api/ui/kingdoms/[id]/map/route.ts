import { prisma } from "@/lib/db";
import { getKingdomMap } from "@/lib/map/kingdom-map";
import { uiRoute } from "@/lib/ui-api";

/** Carte d'un royaume (cache 1 h ; la première lecture fait ~20 appels Jeabslist). */
export const GET = uiRoute(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^\d{1,5}$/.test(id)) return { ok: false, error: "bad_request" };
  const kid = Number(id);
  const exists = await prisma.kingdom.findUnique({ where: { id: kid }, select: { id: true } });
  if (!exists) return { ok: false, error: "not_found" };
  const map = await getKingdomMap(kid);
  return map ? { ok: true, map } : { ok: false, error: "unavailable" };
});
