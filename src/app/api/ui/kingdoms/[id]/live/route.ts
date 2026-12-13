import { prisma } from "@/lib/db";
import { within } from "@/lib/sync/budget";
import { kingdomEvents, kingdomWarPrep, tyrantOfKingdom } from "@/lib/sync/kingdom-live";
import { uiRoute } from "@/lib/ui-api";

/**
 * Sections « en direct » d'une page royaume, chargées par le navigateur (pas
 * par les robots) : événements spéciaux, préparation KvK, division Tyrant.
 */
export const GET = uiRoute(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^\d{1,5}$/.test(id)) return { ok: false, error: "bad_request" };
  const kid = Number(id);
  if (!(await prisma.kingdom.findUnique({ where: { id: kid }, select: { id: true } }))) return { ok: false, error: "not_found" };
  const [events, prep, tyrant] = await Promise.all([
    within(kingdomEvents(kid), 12_000, null),
    within(kingdomWarPrep(kid), 12_000, null),
    within(tyrantOfKingdom(kid), 12_000, null),
  ]);
  return { ok: true, events, prep, tyrant };
});
