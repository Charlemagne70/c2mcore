import { connection } from "next/server";
import { DataTable, type Column } from "@/components/data-table";
import { Tabs } from "@/components/tabs";
import { Card, Empty, PageTitle } from "@/components/ui";
import { getAllianceRanking, getPlayerRanking } from "@/lib/queries";
import { getT } from "@/i18n/server";
import { msg } from "@/i18n/translate";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Classements") };
}

const TABS = [
  { key: "power", label: msg("Gouverneurs · puissance"), href: "/rankings" },
  { key: "kills", label: msg("Gouverneurs · kills"), href: "/rankings?by=kills" },
  { key: "alliances", label: msg("Alliances"), href: "/rankings?by=alliances" },
];

const PLAYER_COLUMNS: Column[] = [
  { key: "player", label: msg("Joueur"), kind: "player" },
  { key: "kingdom", label: msg("Royaume"), kind: "kingdom" },
  { key: "castle", label: msg("Château"), kind: "int", wide: true },
  { key: "power", label: msg("Puissance"), kind: "power" },
  { key: "kills", label: msg("Kills"), kind: "power" },
];

const ALLIANCE_COLUMNS: Column[] = [
  { key: "alliance", label: msg("Alliance"), kind: "alliance" },
  { key: "kingdom", label: msg("Royaume"), kind: "kingdom" },
  { key: "members", label: msg("Membres"), kind: "int", wide: true },
  { key: "power", label: msg("Puissance"), kind: "power" },
  { key: "kills", label: msg("Kills"), kind: "power", wide: true },
];

export default async function RankingsPage({ searchParams }: { searchParams: Promise<{ by?: string }> }) {
  await connection();
  const { by: raw } = await searchParams;
  const by = raw === "kills" || raw === "alliances" ? raw : "power";
  const { t } = await getT();
  const tr = <T extends { label: string }>(list: T[]) => list.map((x) => ({ ...x, label: t(x.label) }));

  let body;
  if (by === "alliances") {
    const rows = await getAllianceRanking(300);
    body = rows.length === 0 ? <Empty>{t("Aucune alliance indexée.")}</Empty> : (
      <DataTable
        columns={tr(ALLIANCE_COLUMNS)}
        rows={rows.map((a) => ({
          alliance: { id: a.id, tag: a.tag, name: a.name, flagUrl: a.flagUrl },
          kingdom: a.kingdomId,
          members: a.memberCount || null,
          power: Number(a.power),
          kills: a.kills != null ? Number(a.kills) : null,
        }))}
        initialSort={{ key: "power", desc: true }}
        pageSize={50}
        facet={{ key: "kingdom", label: t("Royaume") }}
        placeholder={t("Tag, nom ou royaume…")}
      />
    );
  } else {
    const rows = await getPlayerRanking(by, 500);
    body = rows.length === 0 ? <Empty>{t("Aucun gouverneur indexé.")}</Empty> : (
      <DataTable
        columns={tr(PLAYER_COLUMNS)}
        rows={rows.map((p) => ({
          player: { id: p.id, nickname: p.nickname, avatarUrl: p.avatarUrl, allianceId: p.alliance?.id ?? null, allianceTag: p.alliance?.tag ?? null },
          kingdom: p.kingdomId,
          castle: p.castleLevel,
          power: p.power != null ? Number(p.power) : null,
          kills: p.kills != null ? Number(p.kills) : null,
        }))}
        initialSort={{ key: by, desc: true }}
        pageSize={50}
        facet={{ key: "kingdom", label: t("Royaume") }}
        placeholder={t("Pseudo, ID, alliance ou royaume…")}
      />
    );
  }

  return (
    <div>
      <PageTitle kicker={t("Tous royaumes")} title={t("Classements")}>
        {t("Les 500 plus gros gouverneurs et les 300 plus grosses alliances indexés. Tri et filtres instantanés.")}
      </PageTitle>
      <Tabs items={tr(TABS)} active={by} />
      <Card>{body}</Card>
    </div>
  );
}
