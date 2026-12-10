import Link from "next/link";
import { connection } from "next/server";
import { WinGauge } from "@/components/charts";
import { Card, Empty, KingdomBadge, PageTitle, StatTile } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatDate, formatPercent } from "@/lib/format";
import { brierScore, predictKvk } from "@/lib/kvk/predict";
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

  const daysAhead = season ? Math.max(0, (season.startsAt.getTime() - Date.now()) / 86_400_000) : 0;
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
                {pred ? <WinGauge probA={pred.probA} labelA={`#${m.kingdomAId}`} labelB={`#${m.kingdomBId}`} /> : <div className="h-3 rounded-full bg-line" />}
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
