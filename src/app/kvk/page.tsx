import Link from "next/link";
import { connection } from "next/server";
import { WinGauge } from "@/components/charts";
import { Card, Empty, KingdomBadge, PageTitle, StatTile } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatDate, formatPercent, formatPower } from "@/lib/format";
import { brierScore, predictKvk } from "@/lib/kvk/predict";
import { nowMs } from "@/lib/time";
import { getEloTable, getKingdomStrength, getLatestSeason } from "@/lib/queries";

export const metadata = { title: "KvK & prédictions" };

export default async function KvkPage() {
  await connection();
  const [season, elo, history] = await Promise.all([
    getLatestSeason(),
    getEloTable(),
    prisma.kvkMatch.findMany({ where: { winnerKingdomId: { not: null }, predictedProbA: { not: null } } }),
  ]);

  const results = history.map((m) => ({ predictedProbA: m.predictedProbA!, aWon: m.winnerKingdomId === m.kingdomAId }));
  const brier = brierScore(results);
  const hits = results.filter((r) => (r.predictedProbA >= 0.5) === r.aWon).length;

  const daysAhead = season ? Math.max(0, (season.startsAt.getTime() - nowMs()) / 86_400_000) : 0;
  const cards = season
    ? await Promise.all(
        season.matches.map(async (m) => {
          const [a, b] = await Promise.all([getKingdomStrength(m.kingdomAId, elo), getKingdomStrength(m.kingdomBId, elo)]);
          return { m, pred: a && b ? predictKvk(a, b, { daysAhead }) : null };
        }),
      )
    : [];

  return (
    <div className="space-y-6">
      <PageTitle kicker="Kingdom vs Kingdom" title="KvK & prédictions">
        Pronostics calculés à partir de la puissance (top 100 en priorité), de la croissance récente et de l&apos;historique KvK (Elo).{" "}
        <Link href="/kvk/predict" className="text-gold hover:underline">Simuler un affrontement →</Link>
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Saison en cours" value={season ? `S${season.number}` : "—"} hint={season ? `début ${formatDate(season.startsAt)}` : undefined} />
        <StatTile label="Matchs" value={season?.matches.length ?? 0} />
        <StatTile label="Précision du modèle" value={results.length ? formatPercent(hits / results.length) : "—"} hint={`${results.length} KvK passés`} />
        <StatTile label="Score de Brier" value={brier != null ? brier.toFixed(3) : "—"} hint="0 = parfait · 0,25 = hasard" />
      </div>

      <Card title={season ? `Affiches de la saison ${season.number}` : "Affiches"}>
        {cards.length === 0 ? <Empty>Aucun matchup enregistré pour l&apos;instant.</Empty> : (
          <div className="grid gap-4 md:grid-cols-2">
            {cards.map(({ m, pred }) => (
              <Link key={m.id} href={`/kvk/predict?a=${m.kingdomAId}&b=${m.kingdomBId}`} className="block rounded-xl border border-line bg-elev-2/60 p-4 hover:border-gold/60">
                <div className="mb-3 flex items-center justify-between">
                  <KingdomBadge id={m.kingdomAId} />
                  <span className="text-xs uppercase tracking-widest text-dim">
                    {m.winnerKingdomId ? `vainqueur #${m.winnerKingdomId}` : pred ? `confiance ${pred.confidence}` : "données insuffisantes"}
                  </span>
                  <KingdomBadge id={m.kingdomBId} />
                </div>
                <div className="mb-1 text-xs uppercase tracking-wider text-dim">Pronostic {m.predictedProbA != null && "(figé à l'annonce)"}</div>
                {pred || m.predictedProbA != null ? (
                  <WinGauge probA={m.predictedProbA ?? pred!.probA} labelA={`#${m.kingdomAId}`} labelB={`#${m.kingdomBId}`} />
                ) : (
                  <div className="h-3 rounded-full bg-line" />
                )}
                {m.scoreA != null && m.scoreB != null && (
                  <div className="mt-3 flex justify-between text-sm">
                    <span className="num">{formatPower(m.scoreA)}</span>
                    <span className="text-xs uppercase tracking-wider text-dim">points de préparation</span>
                    <span className="num">{formatPower(m.scoreB)}</span>
                  </div>
                )}
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
