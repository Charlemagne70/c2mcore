import { connection } from "next/server";
import { DataTable, type Column } from "@/components/data-table";
import { Tabs } from "@/components/tabs";
import { Card, Empty, PageTitle } from "@/components/ui";
import { formatCount } from "@/lib/format";
import { readBonuses } from "@/lib/island";
import { getIslandBoard, type IslandSort } from "@/lib/queries";
import { getT } from "@/i18n/server";
import { msg } from "@/i18n/translate";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Classement des îles") };
}

const COLUMNS: Column[] = [
  { key: "player", label: msg("Joueur"), kind: "player" },
  { key: "kingdom", label: msg("Royaume"), kind: "kingdom" },
  { key: "prosperity", label: msg("Prospérité"), kind: "int" },
  { key: "likes", label: msg("Likes"), kind: "int" },
  { key: "attack", label: msg("Attaque troupes"), kind: "percent", wide: true },
  { key: "captured", label: msg("Relevée"), kind: "date", wide: true },
];

/** Bonus « Attaque des troupes » de l'île, en fraction (0,98 = +98 %). */
const squadAttack = (bonuses: unknown) => {
  const b = readBonuses(bonuses).find((x) => x.id === 10113);
  return b ? b.value / 10_000 : null;
};

export default async function IslandsPage({ searchParams }: { searchParams: Promise<{ by?: string; kid?: string }> }) {
  await connection();
  const { by: rawBy, kid: rawKid } = await searchParams;
  const by: IslandSort = rawBy === "likes" ? "likes" : "prosperity";
  const kid = /^\d{1,5}$/.test(rawKid ?? "") ? Number(rawKid) : null;
  const { rows, total } = await getIslandBoard({ by, kingdomId: kid, take: kid ? 1000 : 500 });
  const { t, tag } = await getT();
  const q = (b: IslandSort) => `/islands?by=${b}${kid ? `&kid=${kid}` : ""}`;

  return (
    <div>
      <PageTitle kicker={kid ? t("Royaume #{id}", { id: kid }) : t("Tous royaumes")} title={t("Classement des îles")}>
        {t("Les îles relevées par C2MCore API, par prospérité ou par likes.")}{" "}
        {kid ? t("{n} îles relevées dans ce royaume", { n: formatCount(total, tag) }) : t("{n} îles relevées", { n: formatCount(total, tag) })}
        {" : "}{t("la liste s'enrichit chaque jour, et chaque fiche joueur ouverte relit son île.")}
      </PageTitle>

      <form action="/islands" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <input type="hidden" name="by" value={by} />
        <label htmlFor="kid" className="text-dim">{t("Royaume")}</label>
        <input
          id="kid"
          name="kid"
          inputMode="numeric"
          pattern="\d*"
          defaultValue={kid ?? ""}
          placeholder={t("ex. 265")}
          className="w-28 rounded-lg border border-line bg-elev px-3 py-2 text-ink placeholder:text-dim focus:border-gold focus:outline-none"
        />
        <button className="rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 font-semibold text-gold hover:bg-gold/20">{t("Filtrer")}</button>
        {kid && <a href={`/islands?by=${by}`} className="text-dim hover:text-gold">{t("Tous les royaumes")}</a>}
      </form>

      <Tabs
        items={[
          { key: "prosperity", label: t("Prospérité"), href: q("prosperity") },
          { key: "likes", label: t("Likes"), href: q("likes") },
        ]}
        active={by}
      />

      <Card>
        {rows.length === 0 ? (
          <Empty>{kid ? t("Aucune île relevée pour le royaume #{id} pour l'instant.", { id: kid }) : t("Aucune île relevée pour l'instant.")}</Empty>
        ) : (
          <DataTable
            columns={COLUMNS.map((c) => ({ ...c, label: t(c.label) }))}
            rows={rows.map((i) => ({
              player: { id: i.player.id, nickname: i.player.nickname, avatarUrl: i.player.avatarUrl, allianceId: i.player.alliance?.id ?? null, allianceTag: i.player.alliance?.tag ?? null },
              kingdom: i.player.kingdomId,
              prosperity: i.prosperity,
              likes: i.likes,
              attack: squadAttack(i.bonuses),
              captured: i.capturedAt.toISOString(),
            }))}
            initialSort={{ key: by, desc: true }}
            pageSize={50}
            facet={kid ? undefined : { key: "kingdom", label: t("Royaume") }}
            placeholder={t("Pseudo, ID, alliance ou royaume…")}
          />
        )}
      </Card>
    </div>
  );
}
