import Link from "next/link";
import { connection } from "next/server";
import { Avatar } from "@/components/icons";
import { Milestones } from "@/components/milestones";
import { Card, Empty, KingdomBadge, PlayerCell, StatTile, td, th, trow } from "@/components/ui";
import { SearchBox } from "@/components/search-box";
import { formatDateTime, formatPercent, formatPower } from "@/lib/format";
import { getMilestones } from "@/lib/calendar";
import { getKingdomGrowth, getKingdomRanking, getRecentTransfers, getSiteStats, getTopPlayers } from "@/lib/queries";
import { SITE } from "@/lib/site";

export default async function Home() {
  await connection();
  const [players, kingdoms, transfers, milestones, stats, growth] = await Promise.all([
    getTopPlayers(15),
    getKingdomRanking(),
    getRecentTransfers(8),
    getMilestones(),
    getSiteStats(),
    getKingdomGrowth(8),
  ]);
  const nf = (n: number) => n.toLocaleString("fr-FR");

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-line bg-gradient-to-br from-elev to-bg p-8 md:p-12">
        <div className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">Kingshot · stats &amp; renseignement</div>
        <h1 className="mt-3 max-w-2xl font-[family-name:var(--font-display)] text-4xl font-bold leading-tight md:text-5xl">
          {SITE.tagline}
        </h1>
        <p className="mt-3 max-w-xl text-dim">
          Gouverneurs, équipement, héros, alliances, transferts et prédictions KvK — tout au même endroit.
        </p>
        <div className="mt-6 max-w-2xl">
          <SearchBox big />
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Gouverneurs suivis" value={nf(stats.players)} />
        <StatTile label="Alliances" value={nf(stats.alliances)} />
        <StatTile label="Royaumes" value={nf(stats.kingdoms)} />
        <StatTile label="KvK archivés" value={nf(stats.matches)} hint={stats.transfers ? `${nf(stats.transfers)} transferts sur 30 j` : undefined} />
      </div>

      {milestones.length > 0 && (
        <Card title="Prochains rendez-vous" action={<Link href="/calendar" className="text-xs text-gold">Calendrier →</Link>}>
          <Milestones items={milestones} />
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card title="Top gouverneurs" className="lg:col-span-3" action={<Link href="/rankings" className="text-xs text-gold">Classements →</Link>}>
          {players.length === 0 ? (
            <Empty>Aucun joueur indexé pour l&apos;instant.</Empty>
          ) : (
            <table className="w-full text-sm">
              <thead><tr><th className={th}>#</th><th className={th}>Joueur</th><th className={th}>Royaume</th><th className={`${th} text-right`}>Puissance</th></tr></thead>
              <tbody>
                {players.map((p, i) => (
                  <tr key={p.id} className={trow}>
                    <td className={`${td} num text-dim`}>{i + 1}</td>
                    <td className={td}><PlayerCell p={p} /></td>
                    <td className={td}><KingdomBadge id={p.kingdomId} /></td>
                    <td className={`${td} num text-right`}>{formatPower(p.power)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card title="Royaumes les plus puissants" action={<Link href="/kingdoms" className="text-xs text-gold">Tout voir →</Link>}>
            {kingdoms.length === 0 ? (
              <Empty>Aucun royaume indexé.</Empty>
            ) : (
              <ol className="space-y-2 text-sm">
                {kingdoms.slice(0, 8).map((k, i) => (
                  <li key={k.kingdomId} className="flex items-center justify-between">
                    <span className="flex items-center gap-3"><span className="num w-5 text-dim">{i + 1}</span><KingdomBadge id={k.kingdomId} /></span>
                    <span className="num">{formatPower(k.totalPower)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card title="En forte progression · 7 j">
            {growth.length === 0 ? <Empty>Pas encore assez d&apos;historique.</Empty> : (
              <ol className="space-y-2 text-sm">
                {growth.map((g) => (
                  <li key={g.kingdomId} className="flex items-center justify-between gap-2">
                    <KingdomBadge id={g.kingdomId} />
                    <span className="num text-good">+{formatPower(g.gain)}</span>
                    <span className="num w-14 text-right text-xs text-dim">{g.pct != null ? `+${formatPercent(g.pct)}` : ""}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card title="Derniers transferts" action={<Link href="/transfers" className="text-xs text-gold">Tout voir →</Link>}>
            {transfers.length === 0 ? (
              <Empty>Aucun transfert détecté.</Empty>
            ) : (
              <ul className="space-y-2 text-sm">
                {transfers.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2">
                    <Link href={`/players/${t.player.id}`} className="flex min-w-0 items-center gap-2 hover:text-gold">
                      <Avatar src={t.player.avatarUrl} name={t.player.nickname} size="xs" />
                      <span className="truncate">{t.player.nickname}</span>
                    </Link>
                    <span className="flex shrink-0 items-center gap-1">
                      <KingdomBadge id={t.fromKingdomId} /><span className="text-dim">→</span><KingdomBadge id={t.toKingdomId} />
                    </span>
                    <span className="hidden text-xs text-dim sm:inline">{formatDateTime(t.detectedAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
