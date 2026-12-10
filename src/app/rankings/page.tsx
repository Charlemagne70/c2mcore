import { connection } from "next/server";
import { DataTable, type Column } from "@/components/data-table";
import { Tabs } from "@/components/tabs";
import { Card, Empty, PageTitle } from "@/components/ui";
import { getAllianceRanking, getPlayerRanking } from "@/lib/queries";

export const metadata = { title: "Classements" };

const TABS = [
  { key: "power", label: "Gouverneurs · puissance", href: "/rankings" },
  { key: "kills", label: "Gouverneurs · kills", href: "/rankings?by=kills" },
  { key: "alliances", label: "Alliances", href: "/rankings?by=alliances" },
];

const PLAYER_COLUMNS: Column[] = [
  { key: "player", label: "Joueur", kind: "player" },
  { key: "kingdom", label: "Royaume", kind: "kingdom" },
  { key: "castle", label: "Château", kind: "int", wide: true },
  { key: "power", label: "Puissance", kind: "power" },
  { key: "kills", label: "Kills", kind: "power" },
];

const ALLIANCE_COLUMNS: Column[] = [
  { key: "alliance", label: "Alliance", kind: "alliance" },
  { key: "kingdom", label: "Royaume", kind: "kingdom" },
  { key: "members", label: "Membres", kind: "int", wide: true },
  { key: "power", label: "Puissance", kind: "power" },
  { key: "kills", label: "Kills", kind: "power", wide: true },
];

export default async function RankingsPage({ searchParams }: { searchParams: Promise<{ by?: string }> }) {
  await connection();
  const { by: raw } = await searchParams;
  const by = raw === "kills" || raw === "alliances" ? raw : "power";

  let body;
  if (by === "alliances") {
    const rows = await getAllianceRanking(300);
    body = rows.length === 0 ? <Empty>Aucune alliance indexée.</Empty> : (
      <DataTable
        columns={ALLIANCE_COLUMNS}
        rows={rows.map((a) => ({
          alliance: { id: a.id, tag: a.tag, name: a.name, flagUrl: a.flagUrl },
          kingdom: a.kingdomId,
          members: a.memberCount || null,
          power: Number(a.power),
          kills: a.kills != null ? Number(a.kills) : null,
        }))}
        initialSort={{ key: "power", desc: true }}
        pageSize={50}
        facet={{ key: "kingdom", label: "Royaume" }}
        placeholder="Tag, nom ou royaume…"
      />
    );
  } else {
    const rows = await getPlayerRanking(by, 500);
    body = rows.length === 0 ? <Empty>Aucun gouverneur indexé.</Empty> : (
      <DataTable
        columns={PLAYER_COLUMNS}
        rows={rows.map((p) => ({
          player: { id: p.id, nickname: p.nickname, avatarUrl: p.avatarUrl, allianceId: p.alliance?.id ?? null, allianceTag: p.alliance?.tag ?? null },
          kingdom: p.kingdomId,
          castle: p.castleLevel,
          power: p.power != null ? Number(p.power) : null,
          kills: p.kills != null ? Number(p.kills) : null,
        }))}
        initialSort={{ key: by, desc: true }}
        pageSize={50}
        facet={{ key: "kingdom", label: "Royaume" }}
        placeholder="Pseudo, ID, alliance ou royaume…"
      />
    );
  }

  return (
    <div>
      <PageTitle kicker="Tous royaumes" title="Classements">
        Les 500 plus gros gouverneurs et les 300 plus grosses alliances indexés. Tri et filtres instantanés.
      </PageTitle>
      <Tabs items={TABS} active={by} />
      <Card>{body}</Card>
    </div>
  );
}
