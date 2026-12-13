import { Card, Empty, KingdomBadge, PageTitle, PlayerCell, td, th, trow } from "@/components/ui";
import { SearchBox } from "@/components/search-box";
import { formatPower } from "@/lib/format";
import { redirect } from "next/navigation";
import { searchPlayers } from "@/lib/queries";
import { within } from "@/lib/sync/budget";
import { ensureFreshPlayer } from "@/lib/sync/refresh";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Recherche") };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const term = q.trim();
  // Un Governor ID précis (au moins 6 chiffres) : on va le chercher à la source
  // s'il est inconnu ou vieux de plus de 24 h, puis on ouvre directement sa fiche.
  if (/^\d{6,12}$/.test(term)) {
    const outcome = await within(ensureFreshPlayer(term), 12_000, "pending" as const);
    if (outcome !== "not_found" && outcome !== "disabled") {
      const found = await searchPlayers(term, 1);
      if (found[0]?.id === term) redirect(`/players/${term}`);
    }
  }
  const results = await searchPlayers(q);
  const { t } = await getT();
  return (
    <div>
      <PageTitle kicker={t("Recherche")} title={q ? t("Résultats pour « {q} »", { q }) : t("Rechercher un gouverneur")} />
      <div className="mb-6 max-w-2xl"><SearchBox defaultValue={q} /></div>
      <Card>
        {results.length === 0 ? (
          <Empty>{q ? t("Aucun joueur trouvé.") : t("Tape un pseudo, un Governor ID ou un numéro de royaume.")}</Empty>
        ) : (
          <div className="-mx-1 overflow-x-auto px-1"><table className="w-full text-sm">
            <thead><tr><th className={th}>{t("Joueur")}</th><th className={th}>ID</th><th className={th}>{t("Royaume")}</th><th className={`${th} text-right`}>{t("Puissance")}</th></tr></thead>
            <tbody>
              {results.map((p) => (
                <tr key={p.id} className={trow}>
                  <td className={td}><PlayerCell p={p} /></td>
                  <td className={`${td} num text-dim`}>{p.id}</td>
                  <td className={td}><KingdomBadge id={p.kingdomId} /></td>
                  <td className={`${td} num text-right`}>{formatPower(p.power)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Card>
    </div>
  );
}
