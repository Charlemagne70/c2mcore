import { connection } from "next/server";
import { DataTable, type Column, type Row } from "@/components/data-table";
import { Card, Empty, PageTitle } from "@/components/ui";
import { getKingdomRanking } from "@/lib/queries";

export const metadata = { title: "Royaumes" };

const COLUMNS: Column[] = [
  { key: "kingdom", label: "Royaume", kind: "kingdom" },
  { key: "total", label: "Puissance", kind: "power" },
  { key: "top100", label: "Top 100", kind: "power" },
  { key: "players", label: "Joueurs", kind: "int", wide: true },
  { key: "active", label: "Actifs", kind: "int" },
  { key: "measured", label: "Mesuré le", kind: "date", wide: true },
];

export default async function KingdomsPage() {
  await connection();
  const ranking = await getKingdomRanking();
  const rows: Row[] = ranking.map((k) => ({
    kingdom: k.kingdomId,
    total: Number(k.totalPower),
    top100: k.top100Power != null ? Number(k.top100Power) : null,
    players: k.playerCount || null,
    active: k.activePlayers,
    measured: k.capturedAt.toISOString(),
  }));

  return (
    <div>
      <PageTitle kicker="Classement" title="Royaumes">
        {rows.length.toLocaleString("fr-FR")} royaumes indexés. Clique sur une colonne pour trier, tape un numéro pour filtrer.
      </PageTitle>
      <Card>
        {rows.length === 0 ? <Empty>Aucun royaume indexé.</Empty> : (
          <DataTable columns={COLUMNS} rows={rows} initialSort={{ key: "total", desc: true }} placeholder="N° de royaume…" />
        )}
      </Card>
    </div>
  );
}
