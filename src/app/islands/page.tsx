import { connection } from "next/server";
import { DataTable, type Column } from "@/components/data-table";
import { Tabs } from "@/components/tabs";
import { Card, Empty, PageTitle } from "@/components/ui";
import { formatCount } from "@/lib/format";
import { readBonuses } from "@/lib/island";
import { getIslandBoard, type IslandSort } from "@/lib/queries";

export const metadata = { title: "Classement des îles" };

const COLUMNS: Column[] = [
  { key: "player", label: "Joueur", kind: "player" },
  { key: "kingdom", label: "Royaume", kind: "kingdom" },
  { key: "prosperity", label: "Prospérité", kind: "int" },
  { key: "likes", label: "Likes", kind: "int" },
  { key: "attack", label: "Attaque troupes", kind: "percent", wide: true },
  { key: "captured", label: "Relevée", kind: "date", wide: true },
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
  const q = (b: IslandSort) => `/islands?by=${b}${kid ? `&kid=${kid}` : ""}`;

  return (
    <div>
      <PageTitle kicker={kid ? `Royaume #${kid}` : "Tous royaumes"} title="Classement des îles">
        Les îles relevées par C2MCore API, par prospérité ou par likes. {formatCount(total)} île{total > 1 ? "s" : ""} relevée{total > 1 ? "s" : ""}
        {kid ? " dans ce royaume" : ""} : la liste s&apos;enrichit chaque jour, et chaque fiche joueur ouverte relit son île.
      </PageTitle>

      <form action="/islands" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <input type="hidden" name="by" value={by} />
        <label htmlFor="kid" className="text-dim">Royaume</label>
        <input
          id="kid"
          name="kid"
          inputMode="numeric"
          pattern="\d*"
          defaultValue={kid ?? ""}
          placeholder="ex. 265"
          className="w-28 rounded-lg border border-line bg-elev px-3 py-2 text-ink placeholder:text-dim focus:border-gold focus:outline-none"
        />
        <button className="rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 font-semibold text-gold hover:bg-gold/20">Filtrer</button>
        {kid && <a href={`/islands?by=${by}`} className="text-dim hover:text-gold">Tous les royaumes</a>}
      </form>

      <Tabs
        items={[
          { key: "prosperity", label: "Prospérité", href: q("prosperity") },
          { key: "likes", label: "Likes", href: q("likes") },
        ]}
        active={by}
      />

      <Card>
        {rows.length === 0 ? (
          <Empty>{kid ? `Aucune île relevée pour le royaume #${kid} pour l'instant.` : "Aucune île relevée pour l'instant."}</Empty>
        ) : (
          <DataTable
            columns={COLUMNS}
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
            facet={kid ? undefined : { key: "kingdom", label: "Royaume" }}
            placeholder="Pseudo, ID, alliance ou royaume…"
          />
        )}
      </Card>
    </div>
  );
}
