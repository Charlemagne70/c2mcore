import { BattleSimulator } from "@/components/sim/battle-sim";
import { PageTitle } from "@/components/ui";

export const metadata = { title: "Simulateur de combat" };

export default function SimulatorPage() {
  return (
    <div className="space-y-6">
      <PageTitle kicker="Outil" title={<>Simulateur de <span className="text-gold">combat</span></>}>
        <span className="text-sm text-dim">
          Compose deux armées (troupes, héros, bonus) et vois qui gagne, avec les pertes de chaque camp, sur 100 combats simulés.
        </span>
      </PageTitle>
      <BattleSimulator />
    </div>
  );
}
