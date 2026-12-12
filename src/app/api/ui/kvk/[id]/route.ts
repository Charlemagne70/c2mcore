import { prisma } from "@/lib/db";
import { getCurrentUser, hasKvkTools } from "@/lib/auth/session";
import { getMightPulse } from "@/lib/sync/client";
import { refreshMatchIfStale } from "@/lib/sync/kvk";
import { uiRoute } from "@/lib/ui-api";

/**
 * Détail d'un match KvK, scores relevés en direct (moins de 10 min).
 * Le détail jour par jour est réservé au Premium.
 */
export const GET = uiRoute(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^[a-z0-9]{1,40}$/i.test(id)) return { ok: false, error: "bad_request" };
  const match = await prisma.kvkMatch.findUnique({ where: { id }, select: { id: true, kingdomAId: true, scoresUpdatedAt: true, winnerKingdomId: true } });
  if (!match) return { ok: false, error: "not_found" };
  if (!match.winnerKingdomId) await refreshMatchIfStale(match, getMightPulse());
  const m = await prisma.kvkMatch.findUnique({ where: { id }, include: { season: { select: { number: true } } } });
  const premium = hasKvkTools(await getCurrentUser());
  return {
    ok: true,
    match: {
      id: m!.id,
      season: m!.season.number,
      a: m!.kingdomAId,
      b: m!.kingdomBId,
      scoreA: m!.scoreA,
      scoreB: m!.scoreB,
      winner: m!.winnerKingdomId,
      predictedProbA: m!.predictedProbA,
      scoresUpdatedAt: m!.scoresUpdatedAt,
      days: premium ? m!.days : null,
      daysLocked: !premium && Array.isArray(m!.days) && (m!.days as unknown[]).length > 0,
    },
  };
});
