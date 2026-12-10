import { apiRoute, fail, ok } from "@/lib/api";
import { prisma } from "@/lib/db";

/** Alliance : membres connus et historique de puissance. */
export const GET = apiRoute(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^[a-z0-9]{1,40}$/i.test(id)) return fail("bad_request", 400);
  const a = await prisma.alliance.findUnique({
    where: { id },
    include: {
      members: { orderBy: { power: { sort: "desc", nulls: "last" } }, select: { id: true, nickname: true, avatarUrl: true, castleLevel: true, power: true, kills: true, lastSeenAt: true } },
      snapshots: { orderBy: { capturedAt: "asc" }, take: 365 },
    },
  });
  if (!a) return fail("not_found", 404);
  const { snapshots, members, ...alliance } = a;
  return ok({
    alliance,
    members,
    history: snapshots.map((s) => ({ at: s.capturedAt, power: s.power, kills: s.kills, members: s.memberCount, source: s.source })),
  });
});
