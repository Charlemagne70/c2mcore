import Link from "next/link";
import { notFound } from "next/navigation";
import { PowerChart } from "@/components/charts";
import { AllianceTag, Card, Empty, KingdomBadge, PageTitle, StatTile, td, th, trow } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatDate, formatPercent, formatPower } from "@/lib/format";
import { getEloTable, getRecentTransfers, getTopPlayers } from "@/lib/queries";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: `Royaume #${id}` };
}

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
    getTopPlayers(25, id),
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
        <PowerChart label={`Puissance totale du royaume ${id}`} points={kingdom.snapshots.map((s) => ({ t: s.capturedAt, v: Number(s.totalPower) }))} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Alliances">
          {alliances.length === 0 ? <Empty>Aucune alliance connue.</Empty> : (
            <table className="w-full text-sm">
              <thead><tr><th className={th}>Alliance</th><th className={`${th} text-right`}>Membres</th><th className={`${th} text-right`}>Puissance</th><th className={`${th} text-right`}>Part</th></tr></thead>
              <tbody>
                {alliances.map((a) => (
                  <tr key={a.id} className={trow}>
                    <td className={td}><AllianceTag id={a.id} tag={a.tag} /> <span className="text-dim">{a.name}</span></td>
                    <td className={`${td} num text-right`}>{a._count.members}</td>
                    <td className={`${td} num text-right`}>{formatPower(a.power)}</td>
                    <td className={`${td} num text-right text-dim`}>{latest && latest.totalPower > 0n ? formatPercent(Number(a.power) / Number(latest.totalPower)) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
            <table className="w-full text-sm">
              <tbody>
                {players.map((p, i) => (
                  <tr key={p.id} className={trow}>
                    <td className={`${td} num w-8 text-dim`}>{i + 1}</td>
                    <td className={td}>{p.alliance && <><AllianceTag id={p.alliance.id} tag={p.alliance.tag} /> </>}<Link href={`/players/${p.id}`} className="hover:text-gold">{p.nickname}</Link></td>
                    <td className={`${td} num text-right`}>{formatPower(p.power)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
