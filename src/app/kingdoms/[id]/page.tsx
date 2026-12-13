import Link from "next/link";
import { notFound } from "next/navigation";
import { DataTable, type Column } from "@/components/data-table";
import { KingdomEvents } from "@/components/kingdom-events";
import { KingdomLive } from "@/components/kingdom/kingdom-live";
import { TimeChart } from "@/components/time-chart";
import { Card, Empty, KingdomBadge, PageTitle, StatTile, td, th, trow } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatDate, formatPower } from "@/lib/format";
import { getEloTable, getRecentTransfers, getTopPlayers } from "@/lib/queries";
import { ensureKingdomEvents, upcomingEvents } from "@/lib/sync/events";
import { within } from "@/lib/sync/budget";
import { ensureWarRecord, mirrorOutcome } from "@/lib/sync/history";
import { getT } from "@/i18n/server";
import { msg } from "@/i18n/translate";

// Issue du combat vue du royaume affiché (Jeabslist décrit le côté A).
const OUTCOME: Record<string, string> = {
  conquered: msg("château pris"),
  defended: msg("château défendu"),
  lost: msg("château perdu"),
  repelled: msg("attaque repoussée"),
};

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { t } = await getT();
  return { title: t("Royaume #{id}", { id }) };
}

const ALLIANCE_COLUMNS: Column[] = [
  { key: "alliance", label: msg("Alliance"), kind: "alliance" },
  { key: "members", label: msg("Membres"), kind: "int" },
  { key: "power", label: msg("Puissance"), kind: "power" },
  { key: "share", label: msg("Part"), kind: "percent", wide: true },
];

const PLAYER_COLUMNS: Column[] = [
  { key: "player", label: msg("Joueur"), kind: "player" },
  { key: "castle", label: msg("Château"), kind: "int", wide: true },
  { key: "power", label: msg("Puissance"), kind: "power" },
  { key: "kills", label: msg("Kills"), kind: "power", wide: true },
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

  // Complète à la demande le palmarès (une seule fois) et le calendrier (toutes les 6 h).
  await Promise.all([within(ensureWarRecord(id), 8000, false), within(ensureKingdomEvents(id), 8000, "unavailable")]);

  const [players, transfers, elo, matches, events] = await Promise.all([
    getTopPlayers(200, id),
    getRecentTransfers(20, id),
    getEloTable(),
    prisma.kvkMatch.findMany({
      where: { OR: [{ kingdomAId: id }, { kingdomBId: id }] },
      include: { season: true },
      orderBy: { season: { number: "desc" } },
    }),
    upcomingEvents(id),
  ]);
  const latest = kingdom.snapshots.at(-1);
  const rating = elo.get(id);
  const alliances = kingdom.alliances
    .map((a) => ({ ...a, power: a.snapshots[0]?.power ?? 0n }))
    .sort((a, b) => Number(b.power - a.power));
  const inCount = transfers.filter((t) => t.toKingdomId === id).length;
  const wins = matches.filter((m) => m.winnerKingdomId === id).length;
  const played = matches.filter((m) => m.winnerKingdomId != null).length;
  const prepWins = matches.filter((m) => m.prepWinnerId === id).length;
  const prepPlayed = matches.filter((m) => m.prepWinnerId != null).length;
  const now = new Date();
  const { t, tag } = await getT();
  const cols = (list: Column[]) => list.map((c) => ({ ...c, label: t(c.label) }));

  return (
    <div className="space-y-6">
      <PageTitle kicker={t("Royaume")} title={<>{t("Royaume")} <span className="text-gold">#{id}</span>{kingdom.name && <span className="text-dim"> · {kingdom.name}</span>}</>}>
        <span className="mt-1 flex flex-wrap gap-2">
          <Link href={`/kingdoms/${id}/map`} className="btn-gold rounded-lg px-3.5 py-1.5 text-sm">🗺 {t("Carte live")}</Link>
          <Link href={`/kvk/predict?a=${id}`} className="rounded-lg border border-line px-3.5 py-1.5 text-sm text-ink hover:border-gold">{t("Simuler un KvK")}</Link>
          <Link href={`/calendar?kid=${id}`} className="rounded-lg border border-line px-3.5 py-1.5 text-sm text-ink hover:border-gold">{t("Calendrier")}</Link>
        </span>
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label={t("Puissance totale")} value={formatPower(latest?.totalPower)} />
        <StatTile label="Top 100" value={formatPower(latest?.top100Power)} />
        <StatTile label={t("Joueurs actifs")} value={latest?.activePlayers ?? "—"} hint={latest ? t("{n} indexés", { n: latest.playerCount }) : undefined} />
        <StatTile label={t("Bilan KvK")} value={played ? t("{w}V–{l}D", { w: wins, l: played - wins }) : "—"} hint={rating ? `Elo ${Math.round(rating.rating)}` : undefined} />
      </div>

      <Card title={t("Puissance du royaume")}>
        <TimeChart
          label={t("Puissance du royaume #{id}", { id })}
          series={[
            { name: t("Puissance totale"), points: kingdom.snapshots.map((s) => [s.capturedAt.getTime(), Number(s.totalPower)]) },
            { name: "Top 100", points: kingdom.snapshots.filter((s) => s.top100Power != null).map((s) => [s.capturedAt.getTime(), Number(s.top100Power)]) },
          ]}
        />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={t("Alliances ({n})", { n: alliances.length })}>
          {alliances.length === 0 ? <Empty>{t("Aucune alliance connue.")}</Empty> : (
            <DataTable
              columns={cols(ALLIANCE_COLUMNS)}
              rows={alliances.map((al) => ({
                alliance: { id: al.id, tag: al.tag, name: al.name, flagUrl: al.flagUrl },
                members: al.snapshots[0]?.memberCount || al._count.members || null,
                power: Number(al.power),
                share: latest && latest.totalPower > 0n ? Number(al.power) / Number(latest.totalPower) : null,
              }))}
              initialSort={{ key: "power", desc: true }}
              pageSize={15}
              placeholder={t("Tag ou nom d'alliance…")}
              rank={false}
            />
          )}
        </Card>

        <Card title={t("Événements du royaume")} action={<Link href={`/calendar?kid=${id}`} className="text-xs text-gold">{t("Calendrier →")}</Link>}>
          {events.length === 0 ? <Empty>{t("Aucun événement connu pour ce royaume.")}</Empty> : <KingdomEvents events={events.slice(0, 10)} now={now} stacked />}
        </Card>
      </div>

      <KingdomLive kid={id} />

      <Card
        title={t("Historique KvK ({n})", { n: matches.length })}
        action={prepPlayed > 0 ? <span className="text-xs text-dim">{t("Préparation")} : {t("{w}V–{l}D", { w: prepWins, l: prepPlayed - prepWins })}</span> : undefined}
      >
        {matches.length === 0 ? <Empty>{t("Aucun KvK enregistré pour l'instant : l'historique se complète au fil des synchros.")}</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr>
                <th className={th}>{t("Saison")}</th><th className={th}>{t("Date")}</th><th className={th}>{t("Adversaire")}</th>
                <th className={th}>{t("Préparation")}</th><th className={th}>{t("Combat")}</th><th className={`${th} hidden md:table-cell`}>{t("Détail")}</th>
              </tr></thead>
              <tbody>
                {matches.map((m) => {
                  const isA = m.kingdomAId === id;
                  const opp = isA ? m.kingdomBId : m.kingdomAId;
                  const outcome = isA ? m.outcome : mirrorOutcome(m.outcome);
                  const date = m.battleAt ?? m.season.battleAt ?? m.season.startsAt;
                  const res = (w: number | null) =>
                    w == null ? <span className="text-dim">{date && date > now ? t("à venir") : "—"}</span>
                      : w === id ? <span className="text-good">✔ {t("Victoire")}</span> : <span className="text-critical">✖ {t("Défaite")}</span>;
                  return (
                    <tr key={m.id} className={trow}>
                      <td className={`${td} num`}>{m.season.number}</td>
                      <td className={`${td} text-dim`}>{date ? formatDate(date, tag) : "—"}</td>
                      <td className={td}><KingdomBadge id={opp} /></td>
                      <td className={td}>{res(m.prepWinnerId)}</td>
                      <td className={td}>{res(m.winnerKingdomId)}</td>
                      <td className={`${td} hidden text-dim md:table-cell`}>{outcome ? (OUTCOME[outcome] ? t(OUTCOME[outcome]) : outcome) : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card title={t("Top gouverneurs")} className="lg:col-span-3">
          {players.length === 0 ? <Empty>{t("Aucun joueur.")}</Empty> : (
            <DataTable
              columns={cols(PLAYER_COLUMNS)}
              rows={players.map((p) => ({
                player: { id: p.id, nickname: p.nickname, avatarUrl: p.avatarUrl, allianceId: p.alliance?.id ?? null, allianceTag: p.alliance?.tag ?? null },
                castle: p.castleLevel,
                power: p.power != null ? Number(p.power) : null,
                kills: p.kills != null ? Number(p.kills) : null,
              }))}
              initialSort={{ key: "power", desc: true }}
              pageSize={25}
              facet={{ key: "player", label: t("Alliance") }}
              placeholder={t("Pseudo ou ID…")}
            />
          )}
        </Card>
        <Card title={t("Transferts ({in} entrées · {out} sorties)", { in: inCount, out: transfers.length - inCount })} className="lg:col-span-2">
          {transfers.length === 0 ? <Empty>{t("Aucun transfert.")}</Empty> : (
            <ul className="space-y-2 text-sm">
              {transfers.map((tf) => {
                const incoming = tf.toKingdomId === id;
                return (
                  <li key={tf.id} className="flex items-center justify-between gap-2">
                    <span className={`shrink-0 ${incoming ? "text-good" : "text-critical"}`}>{incoming ? `▲ ${t("entrée")}` : `▼ ${t("sortie")}`}</span>
                    <Link href={`/players/${tf.player.id}`} className="min-w-0 flex-1 truncate hover:text-gold">{tf.player.nickname}</Link>
                    <KingdomBadge id={incoming ? tf.fromKingdomId : tf.toKingdomId} />
                    <span className="shrink-0 text-xs text-dim">{formatDate(tf.detectedAt, tag)}</span>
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
