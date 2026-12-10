import { apiRoute, fail, ok } from "@/lib/api";
import { prisma } from "@/lib/db";
import { getTopPlayers } from "@/lib/queries";

/** Royaume : dernière photo, historique, alliances, top 100 joueurs, KvK. */
export const GET = apiRoute(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const kid = Number((await ctx.params).id);
  if (!Number.isInteger(kid) || kid < 1) return fail("bad_request", 400, "Numéro de royaume attendu");
  const kingdom = await prisma.kingdom.findUnique({
    where: { id: kid },
    include: {
      snapshots: { orderBy: { capturedAt: "asc" }, take: 365 },
      alliances: { include: { snapshots: { orderBy: { capturedAt: "desc" }, take: 1 }, _count: { select: { members: true } } } },
      kvkAsA: { include: { season: { select: { number: true } } }, orderBy: { createdAt: "desc" }, take: 20 },
      kvkAsB: { include: { season: { select: { number: true } } }, orderBy: { createdAt: "desc" }, take: 20 },
    },
  });
  if (!kingdom) return fail("not_found", 404);
  const { snapshots, alliances, kvkAsA, kvkAsB, ...info } = kingdom;
  const topPlayers = await getTopPlayers(100, kid);
  return ok({
    kingdom: info,
    latest: snapshots.at(-1) ?? null,
    history: snapshots.map((s) => ({ at: s.capturedAt, totalPower: s.totalPower, top100Power: s.top100Power, players: s.playerCount, source: s.source })),
    alliances: alliances
      .map(({ snapshots: [last], _count, ...a }) => ({ ...a, knownMembers: _count.members, power: last?.power ?? null, memberCount: last?.memberCount ?? null, source: last?.source ?? null }))
      .sort((a, b) => Number((b.power ?? 0n) - (a.power ?? 0n))),
    topPlayers,
    kvk: [...kvkAsA, ...kvkAsB]
      .map((m) => ({ season: m.season.number, opponent: m.kingdomAId === kid ? m.kingdomBId : m.kingdomAId, winner: m.winnerKingdomId, predictedWinProbability: m.predictedProbA == null ? null : m.kingdomAId === kid ? m.predictedProbA : 1 - m.predictedProbA }))
      .sort((a, b) => b.season - a.season),
  });
});
