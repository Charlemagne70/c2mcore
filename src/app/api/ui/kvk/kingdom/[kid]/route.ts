import { prisma } from "@/lib/db";
import { records, verdictFor } from "@/lib/kvk/history";
import { predictKvk } from "@/lib/kvk/predict";
import { getEloTable, getKingdomBoard, getKingdomStrengths, getPastMatches } from "@/lib/queries";
import { uiRoute } from "@/lib/ui-api";

/** Salle de guerre d'un royaume : dernière affiche, face-à-face chiffré et historique KvK. */
export const GET = uiRoute(async (_req: Request, ctx: { params: Promise<{ kid: string }> }) => {
  const { kid: raw } = await ctx.params;
  const kid = Number(raw);
  if (!/^\d{1,5}$/.test(raw) || kid <= 0) return { ok: false, error: "bad_request" };

  const [board, past] = await Promise.all([getKingdomBoard(), getPastMatches()]);
  const me = board.find((r) => r.id === kid) ?? null;
  const mine = past.filter((m) => m.a === kid || m.b === kid).sort((x, y) => y.season - x.season);
  if (!me && mine.length === 0) return { ok: false, error: "not_found" };

  const latest = mine[0] ?? null;
  const oppId = latest ? (latest.a === kid ? latest.b : latest.a) : null;
  const opponent = oppId ? board.find((r) => r.id === oppId) ?? null : null;

  // Chances de la dernière affiche, vues de `kid` : pronostic figé si disponible, sinon calculé.
  let prob: number | null = null;
  let frozen = false;
  if (latest && oppId) {
    const row = await prisma.kvkMatch.findFirst({
      where: { season: { number: latest.season }, kingdomAId: latest.a, kingdomBId: latest.b },
      select: { predictedProbA: true },
    });
    if (row?.predictedProbA != null) {
      frozen = true;
      prob = latest.a === kid ? row.predictedProbA : 1 - row.predictedProbA;
    } else if (latest.winner == null) {
      const strengths = await getKingdomStrengths([kid, oppId], await getEloTable());
      const a = strengths.get(kid);
      const b = strengths.get(oppId);
      if (a && b) prob = predictKvk(a, b, {}).probA;
    }
  }

  const rec = records(past);
  const [myForces, oppForces] = await Promise.all([forces(kid), oppId ? forces(oppId) : null]);
  return {
    ok: true,
    kid,
    me,
    opponent,
    record: rec.get(kid) ?? null,
    opponentRecord: oppId ? rec.get(oppId) ?? null : null,
    current: latest && {
      season: latest.season,
      opponent: oppId,
      prob,
      frozen,
      myScore: latest.a === kid ? latest.scoreA : latest.scoreB,
      oppScore: latest.a === kid ? latest.scoreB : latest.scoreA,
      prepWinner: latest.prepWinner,
      winner: latest.winner,
      verdict: verdictFor(latest, kid),
    },
    forces: { me: myForces, opponent: oppForces },
    headToHead: oppId ? mine.filter((m) => m.a === oppId || m.b === oppId).map((m) => ({ season: m.season, won: m.winner == null ? null : m.winner === kid, verdict: verdictFor(m, kid) })) : [],
    history: mine.map((m) => ({
      season: m.season,
      opponent: m.a === kid ? m.b : m.a,
      verdict: verdictFor(m, kid),
      won: m.winner == null ? null : m.winner === kid,
      myScore: m.a === kid ? m.scoreA : m.scoreB,
      oppScore: m.a === kid ? m.scoreB : m.scoreA,
    })),
  };
});

/** Forces d'un royaume : top 100 des gouverneurs (puissance) et ses 5 premières alliances. */
async function forces(kid: number) {
  const [players, alliances] = await Promise.all([
    prisma.player.findMany({
      where: { kingdomId: kid, power: { not: null } },
      orderBy: { power: "desc" },
      take: 100,
      select: { id: true, nickname: true, avatarUrl: true, power: true, alliance: { select: { tag: true } } },
    }),
    prisma.$queryRaw<{ id: string; tag: string; name: string; power: bigint; memberCount: number }[]>`
      SELECT a.id, a.tag, a.name, s.power, s."memberCount"
      FROM "Alliance" a
      JOIN LATERAL (SELECT power, "memberCount" FROM "AllianceSnapshot" s WHERE s."allianceId" = a.id ORDER BY "capturedAt" DESC LIMIT 1) s ON true
      WHERE a."kingdomId" = ${kid}
      ORDER BY s.power DESC LIMIT 5`,
  ]);
  return {
    curve: players.map((p) => Number(p.power)),
    top: players.slice(0, 10).map((p) => ({ id: p.id, nickname: p.nickname, avatarUrl: p.avatarUrl, power: Number(p.power), tag: p.alliance?.tag ?? null })),
    alliances: alliances.map((a) => ({ id: a.id, tag: a.tag, name: a.name, power: Number(a.power), members: a.memberCount })),
  };
}
