import Link from "next/link";
import { AllianceTag, Card, Empty, KingdomBadge, PageTitle, td, th, trow } from "@/components/ui";
import { SearchBox } from "@/components/search-box";
import { formatPower } from "@/lib/format";
import { searchPlayers } from "@/lib/queries";

export const metadata = { title: "Recherche" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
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
