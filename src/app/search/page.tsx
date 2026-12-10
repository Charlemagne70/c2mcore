import Link from "next/link";
import { AllianceTag, Card, Empty, KingdomBadge, PageTitle, td, th, trow } from "@/components/ui";
import { SearchBox } from "@/components/search-box";
import { formatPower } from "@/lib/format";
import { redirect } from "next/navigation";
import { searchPlayers } from "@/lib/queries";
import { ensureFreshPlayer } from "@/lib/sync/refresh";

export const metadata = { title: "Recherche" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const term = q.trim();
  // Un Governor ID précis (au moins 6 chiffres) : on va le chercher à la source
  // s'il est inconnu ou vieux de plus de 24 h, puis on ouvre directement sa fiche.
  if (/^\d{6,12}$/.test(term)) {
    const outcome = await ensureFreshPlayer(term);
    if (outcome !== "not_found" && outcome !== "disabled") {
      const found = await searchPlayers(term, 1);
      if (found[0]?.id === term) redirect(`/players/${term}`);
    }
  }
  const results = await searchPlayers(q);
  return (
    <div>
      <PageTitle kicker="Recherche" title={q ? `Résultats pour « ${q} »` : "Rechercher un gouverneur"} />
      <div className="mb-6 max-w-2xl"><SearchBox defaultValue={q} /></div>
      <Card>
        {results.length === 0 ? (
          <Empty>{q ? "Aucun joueur trouvé." : "Tape un pseudo, un Governor ID ou un numéro de royaume."}</Empty>
        ) : (
          <table className="w-full text-sm">
            <thead><tr><th className={th}>Joueur</th><th className={th}>ID</th><th className={th}>Royaume</th><th className={`${th} text-right`}>Puissance</th></tr></thead>
            <tbody>
              {results.map((p) => (
                <tr key={p.id} className={trow}>
                  <td className={td}>
                    {p.alliance && <><AllianceTag id={p.alliance.id} tag={p.alliance.tag} /> </>}
                    <Link href={`/players/${p.id}`} className="hover:text-gold">{p.nickname}</Link>
                  </td>
                  <td className={`${td} num text-dim`}>{p.id}</td>
                  <td className={td}><KingdomBadge id={p.kingdomId} /></td>
                  <td className={`${td} num text-right`}>{formatPower(p.power)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
