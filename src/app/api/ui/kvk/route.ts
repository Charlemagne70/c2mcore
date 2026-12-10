import { prisma } from "@/lib/db";
import { getLatestSeason } from "@/lib/queries";
import { uiRoute } from "@/lib/ui-api";

/** Scores de la saison en cours (rafraîchissement du tableau KvK toutes les minutes). */
export const GET = uiRoute(async () => {
  const season = await getLatestSeason();
  if (!season) return { season: null, matches: [] };
  const matches = await prisma.kvkMatch.findMany({
    where: { seasonId: season.id },
    select: { id: true, scoreA: true, scoreB: true, winnerKingdomId: true, scoresUpdatedAt: true },
  });
  return { season: season.number, at: new Date(), matches };
});
