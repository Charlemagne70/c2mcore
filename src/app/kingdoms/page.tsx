import Link from "next/link";
import { connection } from "next/server";
import { Card, Empty, KingdomBadge, PageTitle, td, th, trow } from "@/components/ui";
import { formatDateTime, formatPower } from "@/lib/format";
import { getKingdomRanking } from "@/lib/queries";

export const metadata = { title: "Royaumes" };

const SORTS = {
  total: "Puissance totale",
  top100: "Top 100",
  active: "Joueurs actifs",
} as const;

export default async function KingdomsPage({ searchParams }: { searchParams: Promise<{ sort?: string }> }) {
  await connection();
  const { sort = "total" } = await searchParams;
  const rows = await getKingdomRanking();
  if (sort === "top100") rows.sort((a, b) => Number((b.top100Power ?? 0n) - (a.top100Power ?? 0n)));
  if (sort === "active") rows.sort((a, b) => (b.activePlayers ?? 0) - (a.activePlayers ?? 0));

  return (
    <div>
      <PageTitle kicker="Classement" title="Royaumes">Tous les royaumes indexés, triés selon leur dernière mesure.</PageTitle>
      <div className="mb-4 flex gap-2 text-sm">
        {Object.entries(SORTS).map(([key, label]) => (
          <Link
            key={key}
            href={`/kingdoms?sort=${key}`}
            className={`rounded-lg border px-3 py-1.5 ${sort === key ? "border-gold bg-gold-soft text-gold" : "border-line text-dim hover:text-ink"}`}
          >
            {label}
          </Link>
        ))}
      </div>
      <Card>
        {rows.length === 0 ? <Empty>Aucun royaume indexé.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr>
              <th className={th}>#</th><th className={th}>Royaume</th>
              <th className={`${th} text-right`}>Puissance</th><th className={`${th} text-right`}>Top 100</th>
              <th className={`${th} text-right`}>Joueurs</th><th className={`${th} text-right`}>Actifs</th>
              <th className={`${th} hidden text-right md:table-cell`}>Mesuré le</th>
            </tr></thead>
            <tbody>
              {rows.map((k, i) => (
                <tr key={k.kingdomId} className={trow}>
                  <td className={`${td} num text-dim`}>{i + 1}</td>
                  <td className={td}><KingdomBadge id={k.kingdomId} /></td>
                  <td className={`${td} num text-right`}>{formatPower(k.totalPower)}</td>
                  <td className={`${td} num text-right`}>{formatPower(k.top100Power)}</td>
                  <td className={`${td} num text-right`}>{k.playerCount}</td>
                  <td className={`${td} num text-right`}>{k.activePlayers ?? "—"}</td>
                  <td className={`${td} hidden text-right text-dim md:table-cell`}>{formatDateTime(k.capturedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
