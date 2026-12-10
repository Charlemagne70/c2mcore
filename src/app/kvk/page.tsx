import Link from "next/link";
import { connection } from "next/server";
import { KvkBoard, type KvkRow } from "@/components/kvk-board";
import { Card, Empty, PageTitle, StatTile } from "@/components/ui";
import { getCurrentUser, isPremium } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { formatDate, formatPercent } from "@/lib/format";
import { brierScore, predictKvk } from "@/lib/kvk/predict";
import { nowMs } from "@/lib/time";
import { getEloTable, getKingdomStrengths, getLatestSeason } from "@/lib/queries";

export const metadata = { title: "KvK & prédictions" };

export default async function KvkPage() {
  await connection();
  const [season, elo, history, user] = await Promise.all([
    getLatestSeason(),
    getEloTable(),
    prisma.kvkMatch.findMany({ where: { winnerKingdomId: { not: null }, predictedProbA: { not: null } }, select: { predictedProbA: true, winnerKingdomId: true, kingdomAId: true } }),
    getCurrentUser(),
  ]);

  const results = history.map((m) => ({ predictedProbA: m.predictedProbA!, aWon: m.winnerKingdomId === m.kingdomAId }));
  const brier = brierScore(results);
  const hits = results.filter((r) => (r.predictedProbA >= 0.5) === r.aWon).length;

  const matches = season?.matches ?? [];
  const daysAhead = season ? Math.max(0, (season.startsAt.getTime() - nowMs()) / 86_400_000) : 0;
  const strengths = await getKingdomStrengths(matches.flatMap((m) => [m.kingdomAId, m.kingdomBId]), elo);
  const rows: KvkRow[] = matches
    .map((m) => {
      const a = strengths.get(m.kingdomAId);
      const b = strengths.get(m.kingdomBId);
      return {
        id: m.id,
        a: m.kingdomAId,
        b: m.kingdomBId,
        prob: m.predictedProbA ?? (a && b ? predictKvk(a, b, { daysAhead }).probA : null),
        frozen: m.predictedProbA != null,
        scoreA: m.scoreA != null ? Number(m.scoreA) : null,
        scoreB: m.scoreB != null ? Number(m.scoreB) : null,
        winner: m.winnerKingdomId,
        updatedAt: m.scoresUpdatedAt?.toISOString() ?? null,
      };
    })
    .sort((x, y) => x.a - y.a);
  const scored = rows.filter((r) => r.scoreA != null).length;

  return (
    <div className="space-y-6">
      <PageTitle kicker="Kingdom vs Kingdom" title="KvK & prédictions">
        Pronostics à partir de la puissance (top 100 en priorité), de la croissance récente et de l&apos;historique KvK (Elo).
        Clique sur une affiche pour ses scores en direct.{" "}
        <Link href="/kvk/predict" className="text-gold hover:underline">Simulateur →</Link>
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Saison en cours" value={season ? `S${season.number}` : "—"} hint={season ? `suivie depuis le ${formatDate(season.startsAt)}` : undefined} />
        <StatTile label="Affiches" value={rows.length} hint={`${scored} avec scores`} />
        <StatTile label="Précision du modèle" value={results.length ? formatPercent(hits / results.length) : "—"} hint={`${results.length} KvK passés`} />
        <StatTile label="Score de Brier" value={brier != null ? brier.toFixed(3) : "—"} hint="0 = parfait · 0,25 = hasard" />
      </div>

      <Card title={season ? `Affiches de la saison ${season.number}` : "Affiches"}>
        {rows.length === 0 ? <Empty>Aucune affiche enregistrée pour l&apos;instant : elles arrivent avec la synchro KvK.</Empty> : <KvkBoard rows={rows} premium={isPremium(user)} />}
      </Card>
    </div>
  );
}
