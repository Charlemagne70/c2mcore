import Link from "next/link";
import { connection } from "next/server";
import { Crest } from "@/components/crest";
import { Glyph } from "@/components/glyphs";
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
      <section className="panel relative overflow-hidden px-6 py-10 md:px-12 md:py-14">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -left-24 -top-32 h-80 w-80 rounded-full bg-[#2b4fb3]/30 blur-3xl" />
          <div className="absolute -bottom-40 right-10 h-96 w-96 rounded-full bg-gold/15 blur-3xl" />
          <svg className="absolute inset-0 h-full w-full opacity-[0.07]" aria-hidden>
            <defs>
              <pattern id="hero-grid" width="44" height="44" patternUnits="userSpaceOnUse">
                <path d="M44 0H0v44" fill="none" stroke="#e8b84a" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#hero-grid)" />
          </svg>
        </div>
        <div className="relative grid items-center gap-10 md:grid-cols-[1.35fr_1fr]">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">
              <span className="h-px w-8 bg-gradient-to-r from-transparent to-gold" aria-hidden />
              Kingshot · stats &amp; renseignement
            </div>
            <h1 className="mt-4 font-[family-name:var(--font-display)] text-4xl font-bold leading-[1.1] tracking-wide md:text-[3.4rem]">
              <span className="gold-text animate-sheen">{SITE.tagline}</span>
            </h1>
            <p className="mt-4 max-w-xl text-lg text-dim">
              Gouverneurs, héros, alliances, transferts, historique KvK et pronostics — tout le renseignement de ton royaume, au même endroit.
            </p>
            <div className="mt-7 max-w-2xl">
              <SearchBox big />
            </div>
            <div className="mt-5 flex flex-wrap gap-2 text-sm">
              {[
                ["/kvk", "KvK en direct"],
                ["/rankings", "Classements"],
                ["/calendar", "Calendrier"],
                ["/gift-codes", "Codes cadeaux"],
              ].map(([href, label]) => (
                <Link key={href} href={href} className="rounded-full border border-line bg-bg/40 px-3.5 py-1.5 text-dim transition hover:border-gold/60 hover:text-gold">
                  {label}
                </Link>
              ))}
            </div>
          </div>
          <div className="relative mx-auto hidden aspect-square w-full max-w-[320px] md:block" aria-hidden>
            <div className="absolute inset-0 rounded-full border border-gold/20" />
            <div className="absolute inset-6 rounded-full border border-dashed border-gold/15 [animation:spin_60s_linear_infinite]" />
            <div className="absolute inset-12 rounded-full bg-gold/10 blur-2xl" />
            <div className="absolute inset-0 grid place-items-center animate-float">
              <Crest className="h-48 w-48 drop-shadow-[0_10px_40px_rgba(232,184,74,0.35)]" />
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile icon={Glyph.users()} label="Gouverneurs suivis" value={nf(stats.players)} />
        <StatTile icon={Glyph.flag()} label="Alliances" value={nf(stats.alliances)} />
        <StatTile icon={Glyph.castle()} label="Royaumes" value={nf(stats.kingdoms)} />
        <StatTile icon={Glyph.swords()} label="KvK archivés" value={nf(stats.matches)} hint={stats.transfers ? `${nf(stats.transfers)} transferts sur 30 j` : undefined} />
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
