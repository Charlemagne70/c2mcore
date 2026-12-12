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
