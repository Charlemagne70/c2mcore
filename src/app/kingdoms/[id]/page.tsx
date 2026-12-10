import Link from "next/link";
import { notFound } from "next/navigation";
import { DataTable, type Column } from "@/components/data-table";
import { TimeChart } from "@/components/time-chart";
import { Card, Empty, KingdomBadge, PageTitle, StatTile } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatDate, formatPower } from "@/lib/format";
import { getEloTable, getRecentTransfers, getTopPlayers } from "@/lib/queries";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `Royaume #${id}` };
}

const ALLIANCE_COLUMNS: Column[] = [
  { key: "alliance", label: "Alliance", kind: "alliance" },
  { key: "members", label: "Membres", kind: "int" },
  { key: "power", label: "Puissance", kind: "power" },
  { key: "share", label: "Part", kind: "percent", wide: true },
];

const PLAYER_COLUMNS: Column[] = [
  { key: "player", label: "Joueur", kind: "player" },
  { key: "castle", label: "Château", kind: "int", wide: true },
  { key: "power", label: "Puissance", kind: "power" },
  { key: "kills", label: "Kills", kind: "power", wide: true },
];

export default async function KingdomPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const kingdom = await prisma.kingdom.findUnique({
    where: { id },
    include: {
      snapshots: { orderBy: { capturedAt: "asc" } },
      alliances: { include: { snapshots: { orderBy: { capturedAt: "desc" }, take: 1 }, _count: { select: { members: true } } } },
    },
  });
  if (!kingdom) notFound();

  const [players, transfers, elo, matches] = await Promise.all([
    getTopPlayers(200, id),
    getRecentTransfers(20, id),
    getEloTable(),
    prisma.kvkMatch.findMany({
      where: { OR: [{ kingdomAId: id }, { kingdomBId: id }] },
      include: { season: true },
      orderBy: { season: { number: "desc" } },
    }),
  ]);
  const latest = kingdom.snapshots.at(-1);
  const rating = elo.get(id);
  const alliances = kingdom.alliances
    .map((a) => ({ ...a, power: a.snapshots[0]?.power ?? 0n }))
    .sort((a, b) => Number(b.power - a.power));
  const inCount = transfers.filter((t) => t.toKingdomId === id).length;
  const wins = matches.filter((m) => m.winnerKingdomId === id).length;
  const played = matches.filter((m) => m.winnerKingdomId != null).length;

  return (
    <div className="space-y-6">
      <PageTitle kicker="Royaume" title={<>Royaume <span className="text-gold">#{id}</span>{kingdom.name && <span className="text-dim"> · {kingdom.name}</span>}</>}>
        <Link href={`/kvk/predict?a=${id}`} className="text-gold hover:underline">Simuler un KvK contre…</Link>
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Puissance totale" value={formatPower(latest?.totalPower)} />
        <StatTile label="Top 100" value={formatPower(latest?.top100Power)} />
        <StatTile label="Joueurs actifs" value={latest?.activePlayers ?? "—"} hint={latest ? `${latest.playerCount} indexés` : undefined} />
        <StatTile label="Bilan KvK" value={played ? `${wins} V – ${played - wins} D` : "—"} hint={rating ? `Elo ${Math.round(rating.rating)}` : undefined} />
      </div>

      <Card title="Puissance du royaume">
        <TimeChart
          label={`Puissance du royaume ${id}`}
          series={[
            { name: "Puissance totale", points: kingdom.snapshots.map((s) => [s.capturedAt.getTime(), Number(s.totalPower)]) },
            { name: "Top 100", points: kingdom.snapshots.filter((s) => s.top100Power != null).map((s) => [s.capturedAt.getTime(), Number(s.top100Power)]) },
          ]}
        />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={`Alliances (${alliances.length})`}>
          {alliances.length === 0 ? <Empty>Aucune alliance connue.</Empty> : (
            <DataTable
              columns={ALLIANCE_COLUMNS}
              rows={alliances.map((al) => ({
                alliance: { id: al.id, tag: al.tag, name: al.name, flagUrl: al.flagUrl },
                members: al.snapshots[0]?.memberCount || al._count.members || null,
                power: Number(al.power),
                share: latest && latest.totalPower > 0n ? Number(al.power) / Number(latest.totalPower) : null,
              }))}
              initialSort={{ key: "power", desc: true }}
              pageSize={15}
              placeholder="Tag ou nom d'alliance…"
              rank={false}
            />
          )}
        </Card>

        <Card title="Historique KvK">
          {matches.length === 0 ? <Empty>Aucun KvK enregistré.</Empty> : (
            <ul className="space-y-2 text-sm">
              {matches.map((m) => {
                const opp = m.kingdomAId === id ? m.kingdomBId : m.kingdomAId;
                const result = m.winnerKingdomId == null ? "à venir" : m.winnerKingdomId === id ? "Victoire" : "Défaite";
                return (
                  <li key={m.id} className="flex items-center justify-between">
                    <span className="text-dim">Saison {m.season.number}</span>
                    <span className="flex items-center gap-1">vs <KingdomBadge id={opp} /></span>
                    <span className={result === "Victoire" ? "text-good" : result === "Défaite" ? "text-critical" : "text-dim"}>
                      {result === "Victoire" ? "✔ " : result === "Défaite" ? "✖ " : ""}{result}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card title="Top gouverneurs" className="lg:col-span-3">
          {players.length === 0 ? <Empty>Aucun joueur.</Empty> : (
            <DataTable
              columns={PLAYER_COLUMNS}
              rows={players.map((p) => ({
                player: { id: p.id, nickname: p.nickname, avatarUrl: p.avatarUrl, allianceId: p.alliance?.id ?? null, allianceTag: p.alliance?.tag ?? null },
                castle: p.castleLevel,
                power: p.power != null ? Number(p.power) : null,
                kills: p.kills != null ? Number(p.kills) : null,
              }))}
              initialSort={{ key: "power", desc: true }}
              pageSize={25}
              facet={{ key: "player", label: "Alliance" }}
              placeholder="Pseudo ou ID…"
            />
          )}
        </Card>
        <Card title={`Transferts (${inCount} entrées · ${transfers.length - inCount} sorties)`} className="lg:col-span-2">
          {transfers.length === 0 ? <Empty>Aucun transfert.</Empty> : (
            <ul className="space-y-2 text-sm">
              {transfers.map((t) => {
                const incoming = t.toKingdomId === id;
                return (
                  <li key={t.id} className="flex items-center justify-between gap-2">
                    <span className={incoming ? "text-good" : "text-critical"}>{incoming ? "▲ entrée" : "▼ sortie"}</span>
                    <Link href={`/players/${t.player.id}`} className="truncate hover:text-gold">{t.player.nickname}</Link>
                    <KingdomBadge id={incoming ? t.fromKingdomId : t.toKingdomId} />
                    <span className="text-xs text-dim">{formatDate(t.detectedAt)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
