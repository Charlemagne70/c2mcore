import { PremiumGate } from "@/components/premium";
import { getCurrentUser, hasKvkTools } from "@/lib/auth/session";
import Link from "next/link";
import { WinGauge } from "@/components/charts";
import { CompareTable, PairForm } from "@/components/compare-table";
import { Card, Empty, PageTitle } from "@/components/ui";
import { compareMetrics, type MetricDef } from "@/lib/compare";
import { predictKvk, type KingdomStrength } from "@/lib/kvk/predict";
import { getEloTable, getKingdomStrength } from "@/lib/queries";
import { getT } from "@/i18n/server";
import { msg } from "@/i18n/translate";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Comparer deux royaumes") };
}

const METRICS: MetricDef<KingdomStrength>[] = [
  { key: "total", label: msg("Puissance totale"), get: (k) => k.totalPower },
  { key: "top100", label: msg("Top 100"), get: (k) => k.top100Power },
  { key: "active", label: msg("Puissance active"), get: (k) => k.activePower },
  { key: "growth", label: msg("Croissance 7 j (‰)"), get: (k) => (k.growth7d == null ? null : Math.round(k.growth7d * 1000)) },
  { key: "elo", label: msg("Elo KvK"), get: (k) => (k.elo ? Math.round(k.elo.rating) : null) },
];

export default async function CompareKingdomsPage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  const user = await getCurrentUser();
  const { t } = await getT();
  if (!hasKvkTools(user)) {
    return (
      <div className="space-y-6">
        <PageTitle kicker={t("Face à face")} title={t("Comparer deux royaumes")} />
        <PremiumGate user={user} feature={msg("La comparaison de royaumes")} next="/compare/kingdoms" />
      </div>
    );
  }
  const { a = "", b = "" } = await searchParams;
  const elo = await getEloTable();
  const [ka, kb] = await Promise.all([
    /^\d+$/.test(a) ? getKingdomStrength(Number(a), elo) : null,
    /^\d+$/.test(b) ? getKingdomStrength(Number(b), elo) : null,
  ]);
  return (
    <div className="space-y-6">
      <PageTitle kicker={t("Face à face")} title={t("Comparer deux royaumes")} />
      <PairForm action="/compare/kingdoms" a={a} b={b} placeholder={t("N° de royaume")} />
      {(a && !ka) || (b && !kb) ? <Empty>{t("Royaume sans données :")} {[a && !ka && a, b && !kb && b].filter(Boolean).join(", ")}</Empty> : null}
      {ka && kb && (
        <>
          <Card title={t("Pronostic KvK si ces royaumes s'affrontaient")}>
            <WinGauge probA={predictKvk(ka, kb).probA} labelA={`#${ka.kingdomId}`} labelB={`#${kb.kingdomId}`} />
            <Link href={`/kvk/predict?a=${ka.kingdomId}&b=${kb.kingdomId}`} className="mt-3 inline-block text-sm text-gold hover:underline">{t("Détail du modèle →")}</Link>
          </Card>
          <Card title={t("Statistiques")}>
            <CompareTable rows={compareMetrics(ka, kb, METRICS.map((m) => ({ ...m, label: t(m.label) })))} nameA={t("Royaume #{id}", { id: ka.kingdomId })} nameB={t("Royaume #{id}", { id: kb.kingdomId })} />
          </Card>
        </>
      )}
    </div>
  );
}
