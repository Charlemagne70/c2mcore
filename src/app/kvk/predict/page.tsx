import { PremiumGate } from "@/components/premium";
import { getCurrentUser, hasKvkTools } from "@/lib/auth/session";
import { WinGauge } from "@/components/charts";
import { PairForm } from "@/components/compare-table";
import { Card, Empty, PageTitle, td, trow } from "@/components/ui";
import { formatPercent, formatPower } from "@/lib/format";
import { CONFIDENCE_LABEL } from "@/lib/kvk/labels";
import { POWER_EXPONENT, predictKvk } from "@/lib/kvk/predict";
import { getEloTable, getKingdomStrength } from "@/lib/queries";
import { getT } from "@/i18n/server";
import { msg } from "@/i18n/translate";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Simulateur KvK") };
}

const BASIS = { top100: msg("puissance du top 100"), active: msg("puissance des joueurs actifs"), total: msg("puissance totale") };

export default async function PredictPage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string; days?: string }> }) {
  const user = await getCurrentUser();
  const { t, tag } = await getT();
  if (!hasKvkTools(user)) {
    return (
      <div className="space-y-6">
        <PageTitle kicker={t("Simulateur")} title={t("Qui gagnerait le KvK ?")} />
        <PremiumGate user={user} feature={msg("Le simulateur KvK détaillé")} next="/kvk/predict" />
      </div>
    );
  }
  const { a = "", b = "", days = "0" } = await searchParams;
  const daysAhead = Math.min(60, Math.max(0, Number(days) || 0));
  const elo = await getEloTable();
  const [ka, kb] = await Promise.all([
    /^\d+$/.test(a) ? getKingdomStrength(Number(a), elo) : null,
    /^\d+$/.test(b) ? getKingdomStrength(Number(b), elo) : null,
  ]);
  const pred = ka && kb ? predictKvk(ka, kb, { daysAhead }) : null;

  return (
    <div className="space-y-6">
      <PageTitle kicker={t("Simulateur")} title={t("Qui gagnerait le KvK ?")}>
        {t("Choisis deux royaumes. Le modèle est transparent : chaque étape du calcul est affichée.")}
      </PageTitle>
      <PairForm action="/kvk/predict" a={a} b={b} placeholder={t("N° de royaume")} />
      {(a && !ka) || (b && !kb) ? <Empty>{t("Pas de mesure pour : {list}", { list: [a && !ka && a, b && !kb && b].filter(Boolean).join(", ") })}</Empty> : null}

      {pred && ka && kb && (
        <>
          <Card title={t("Pronostic")}>
            <WinGauge probA={pred.probA} labelA={`#${ka.kingdomId}`} labelB={`#${kb.kingdomId}`} />
            <p className="mt-3 text-sm text-dim">
              {pred.favorite ? <>{t("Favori :")} <span className="font-semibold text-ink">#{pred.favorite}</span></> : t("Match trop serré pour désigner un favori")}
              {" · "}{t("confiance {level}", { level: t(CONFIDENCE_LABEL[pred.confidence]) })}
            </p>
          </Card>
          <Card title={t("Détail du calcul")}>
            <table className="w-full text-sm">
              <tbody>
                <tr className={trow}><td className={td}>{t("Base de comparaison")}</td><td className={`${td} text-right`}>{t(BASIS[pred.basis])}</td></tr>
                <tr className={trow}><td className={td}>{daysAhead > 0 ? t("Puissance projetée à J+{n}", { n: Math.round(daysAhead) }) : t("Puissance projetée")}</td><td className={`${td} num text-right`}>{formatPower(pred.projectedPowerA)} vs {formatPower(pred.projectedPowerB)}</td></tr>
                <tr className={trow}><td className={td}>{t("Croissance 7 j")}</td><td className={`${td} num text-right`}>{ka.growth7d != null ? formatPercent(ka.growth7d, 1, tag) : "—"} vs {kb.growth7d != null ? formatPercent(kb.growth7d, 1, tag) : "—"}</td></tr>
                <tr className={trow}><td className={td}>{t("Probabilité « puissance » (exposant {n})", { n: POWER_EXPONENT })}</td><td className={`${td} num text-right`}>{formatPercent(pred.powerProbA, undefined, tag)}</td></tr>
                <tr className={trow}><td className={td}>Elo KvK</td><td className={`${td} num text-right`}>{Math.round(ka.elo?.rating ?? 1500)} ({ka.elo?.games ?? 0} KvK) vs {Math.round(kb.elo?.rating ?? 1500)} ({kb.elo?.games ?? 0} KvK)</td></tr>
                <tr className={trow}><td className={td}>{t("Probabilité « Elo »")}</td><td className={`${td} num text-right`}>{formatPercent(pred.eloProbA, undefined, tag)}</td></tr>
                <tr className={trow}><td className={td}>{t("Poids de l'Elo dans le mélange")}</td><td className={`${td} num text-right`}>{formatPercent(pred.eloWeight, undefined, tag)}</td></tr>
                <tr className={trow}><td className={`${td} font-semibold`}>{t("Résultat pour #{id}", { id: ka.kingdomId })}</td><td className={`${td} num text-right font-semibold`}>{formatPercent(pred.probA, 1, tag)}</td></tr>
              </tbody>
            </table>
            <form action="/kvk/predict" className="mt-4 flex items-center gap-2 text-sm">
              <input type="hidden" name="a" value={a} /><input type="hidden" name="b" value={b} />
              <label htmlFor="days" className="text-dim">{t("Projeter à")}</label>
              <input id="days" name="days" type="number" min={0} max={60} defaultValue={daysAhead} className="h-9 w-20 rounded-lg border border-line bg-bg/70 px-2" />
              <span className="text-dim">{t("jours")}</span>
              <button className="h-9 rounded-lg border border-gold px-3 text-gold">{t("Recalculer")}</button>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
