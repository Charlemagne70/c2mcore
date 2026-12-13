import { BattleSimulator } from "@/components/sim/battle-sim";
import { PageTitle } from "@/components/ui";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Simulateur de combat") };
}

export default async function SimulatorPage() {
  const { t } = await getT();
  return (
    <div className="space-y-6">
      <PageTitle kicker={t("Outil")} title={t("Simulateur de combat")}>
        <span className="text-sm text-dim">
          {t("Compose deux armées (troupes, héros, bonus) et vois qui gagne, avec les pertes de chaque camp, sur 100 combats simulés.")}
        </span>
      </PageTitle>
      <BattleSimulator />
    </div>
  );
}
