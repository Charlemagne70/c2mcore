import { img } from "@/lib/img";
import Link from "next/link";
import { connection } from "next/server";
import { CountUp } from "@/components/count-up";
import { Crest } from "@/components/crest";
import { Glyph } from "@/components/glyphs";
import { Avatar, ItemIcon } from "@/components/icons";
import { Milestones } from "@/components/milestones";
import { RecentPlayers } from "@/components/recent-players";
import { Card, Empty, KingdomBadge, PlayerCell, td, th, trow } from "@/components/ui";
import { SearchBox } from "@/components/search-box";
import { formatCount, formatPercent, formatPower } from "@/lib/format";
import { getMilestones } from "@/lib/calendar";
import { prisma } from "@/lib/db";
import { getHomeHighlights, getKingdomGrowth, getKingdomRanking, getRecentTransfers, getSiteStats, getTopPlayers } from "@/lib/queries";
import { MyKingdomHome } from "@/components/my-kingdom-home";
import { SITE } from "@/lib/site";
import { netTransfers } from "@/lib/transfers";
import { getT } from "@/i18n/server";
import { msg, type T } from "@/i18n/translate";

const MEDALS = [
  { ring: "ring-gold", badge: "bg-gold text-bg", glow: "shadow-[0_0_40px_-10px_var(--gold)]", label: msg("1er") },
  { ring: "ring-slate-300/80", badge: "bg-slate-300 text-bg", glow: "shadow-[0_0_30px_-12px_#cbd5e1]", label: msg("2e") },
  { ring: "ring-amber-700", badge: "bg-amber-700 text-ink", glow: "shadow-[0_0_30px_-12px_#b45309]", label: msg("3e") },
];

function ago(d: Date | null | undefined, now: number, t: T) {
  if (!d) return null;
  const m = Math.max(0, Math.round((now - d.getTime()) / 60000));
  if (m < 60) return t("il y a {n} min", { n: m });
  const h = Math.round(m / 60);
  return h < 48 ? t("il y a {n} h", { n: h }) : t("il y a {n} j", { n: Math.round(h / 24) });
}

export default async function Home() {
  await connection();
  const { t, tag } = await getT();
  const [players, kingdoms, rawTransfers, milestones, stats, growth, lastSync, highlights] = await Promise.all([
    getTopPlayers(15),
    getKingdomRanking(),
    getRecentTransfers(400),
    getMilestones(),
    getSiteStats(),
    getKingdomGrowth(8),
    prisma.syncRun.findFirst({ where: { status: { in: ["ok", "partial"] } }, orderBy: { startedAt: "desc" }, select: { finishedAt: true, startedAt: true } }),
    getHomeHighlights(),
  ]);
  const now = new Date().getTime();
  const synced = ago(lastSync?.finishedAt ?? lastSync?.startedAt, now, t);
  const transfers = netTransfers(rawTransfers).slice(0, 8);
  const podium = players.slice(0, 3);
  const leader = players[0];
  const maxPower = Math.max(1, Number(leader?.power ?? 1));
  const { climber, hero, added } = highlights;
  const topKingdoms = kingdoms.slice(0, 8);
  const maxKingdom = Math.max(1, ...topKingdoms.map((k) => Number(k.totalPower)));
  const maxGain = Math.max(1, ...growth.map((g) => Number(g.gain)));

  return (
    <div className="space-y-8">
      <section className="panel relative overflow-hidden px-5 py-7 sm:px-8 md:px-12 md:py-12">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -left-24 -top-32 h-80 w-80 rounded-full bg-[#2b4fb3]/30 blur-3xl" />
          <div className="absolute -bottom-40 right-10 h-96 w-96 rounded-full bg-gold/15 blur-3xl" />
          <svg className="absolute inset-0 h-full w-full opacity-[0.07] [mask-image:radial-gradient(ellipse_at_30%_40%,#000,transparent_75%)]" aria-hidden>
            <defs>
              <pattern id="hero-grid" width="44" height="44" patternUnits="userSpaceOnUse">
                <path d="M44 0H0v44" fill="none" stroke="#e8b84a" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#hero-grid)" />
          </svg>
          <Crest className="absolute -right-16 -top-10 hidden h-72 w-72 rotate-12 opacity-[0.05] lg:block" />
        </div>

        <div className="relative grid grid-cols-[minmax(0,1fr)] items-center gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-12">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">
              <span className="flex items-center gap-2">
                <span className="h-px w-8 bg-gradient-to-r from-transparent to-gold" aria-hidden />
                {t("Kingshot · stats & renseignement")}
              </span>
              {synced && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-good/40 bg-good/10 px-2.5 py-0.5 text-[10px] tracking-[0.12em] text-good">
                  <span className="relative flex h-1.5 w-1.5" aria-hidden>
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-good opacity-70" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-good" />
                  </span>
                  {t("En direct · synchro {ago}", { ago: synced })}
                </span>
              )}
            </div>
            <h1 className="mt-4 font-[family-name:var(--font-display)] text-[2rem] font-bold leading-[1.1] tracking-wide sm:text-5xl md:text-[3.4rem]">
              <span className="gold-text animate-sheen">{t(SITE.tagline)}</span>
            </h1>
            <p className="mt-4 max-w-xl text-base text-dim sm:text-lg">
              {t("Gouverneurs, héros, alliances, transferts, historique KvK et pronostics — tout le renseignement de ton royaume, au même endroit.")}
            </p>
            <div className="mt-6 max-w-2xl">
              <SearchBox big />
            </div>
            <div className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 text-sm sm:mx-0 sm:flex-wrap sm:px-0">
              {(
                [
                  ["/kvk", "KvK", Glyph.swords],
                  ["/rankings", msg("Classements"), Glyph.trend],
                  ["/calendar", msg("Calendrier"), Glyph.hourglass],
                  ["/gift-codes", msg("Codes cadeaux"), Glyph.gift],
                ] as const
              ).map(([href, label, icon]) => (
                <Link key={href} href={href} className="group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-bg/40 px-3.5 py-1.5 text-dim transition hover:-translate-y-0.5 hover:border-gold/60 hover:text-gold">
                  <span className="text-dim/80 group-hover:text-gold">{icon("h-3.5 w-3.5")}</span>
                  {t(label)}
                </Link>
              ))}
            </div>

            <dl className="mt-7 grid max-w-2xl grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line/60 sm:grid-cols-4">
              {(
                [
                  [msg("Gouverneurs"), stats.players, Glyph.users],
                  [msg("Alliances"), stats.alliances, Glyph.flag],
                  [msg("Royaumes"), stats.kingdoms, Glyph.castle],
                  [msg("KvK archivés"), stats.matches, Glyph.swords],
                ] as const
              ).map(([label, value, icon]) => (
                <div key={label} className="bg-bg/70 px-4 py-3 backdrop-blur">
                  <dt className="flex items-center gap-1.5 whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.14em] text-dim">
                    <span className="text-gold">{icon("h-3.5 w-3.5")}</span>
                    {t(label)}
                  </dt>
                  <dd className="mt-1 text-xl font-bold text-ink"><CountUp value={value} /></dd>
                </div>
              ))}
            </dl>
          </div>

          <aside aria-labelledby="now-title" className="relative min-w-0 rounded-2xl border border-line bg-bg/55 p-4 shadow-[0_30px_60px_-30px_#000] backdrop-blur-md sm:p-5">
            <div aria-hidden className="pointer-events-none absolute inset-x-6 -top-px h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent" />
            <h2 id="now-title" className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
              <span className="relative flex h-2 w-2" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-gold" />
              </span>
              {t("En ce moment")}
            </h2>
            <ul className="mt-4 space-y-2.5">
              {leader && (
                <li>
                  <Link href={`/players/${leader.id}`} className="tile group flex items-center gap-3 px-3.5 py-3">
                    <span className="relative shrink-0 rounded-full ring-2 ring-gold ring-offset-2 ring-offset-elev">
                      <Avatar src={leader.avatarUrl} name={leader.nickname} size="sm" />
                      <span className="absolute -right-1.5 -top-2.5 text-gold drop-shadow">{Glyph.crown("h-4 w-4")}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-dim">{t("Gouverneur n°1")}</span>
                      <span className="block truncate font-semibold text-ink group-hover:text-gold">{leader.nickname}</span>
                    </span>
                    <span className="text-right">
                      <span className="num block font-black text-gold">{formatPower(leader.power)}</span>
                      <span className="num block text-[11px] text-dim">#{leader.kingdomId}</span>
                    </span>
                  </Link>
                </li>
              )}
              {climber && (
                <li>
                  <Link href={`/players/${climber.id}`} className="tile group flex items-center gap-3 px-3.5 py-3">
                    <span className="relative shrink-0">
                      <Avatar src={climber.avatarUrl} name={climber.nickname} size="sm" />
                      <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-good text-bg">{Glyph.trend("h-2.5 w-2.5")}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-dim">{t("Plus forte progression · 7 j")}</span>
                      <span className="block truncate font-semibold text-ink group-hover:text-gold">{climber.nickname}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="num block font-bold text-good">+{formatPower(climber.gain)}</span>
                      <span className="num block text-[11px] text-dim">#{climber.kingdomId}{climber.pct != null && ` · +${formatPercent(climber.pct, 0, tag)}`}</span>
                    </span>
                  </Link>
                </li>
              )}
              {hero && (
                <li>
                  <div className="tile flex items-center gap-3 px-3.5 py-3">
                    <ItemIcon src={hero.iconUrl} label={hero.name} rarity={hero.rarity} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-dim">{t("Héros le plus joué")}</span>
                      <span className="block truncate font-semibold text-ink">{hero.name}</span>
                    </span>
                    {hero.share != null && (
                      <span className="shrink-0 text-right">
                        <span className="num block font-bold text-gold">{formatPercent(hero.share, 0, tag)}</span>
                        <span className="block text-[11px] text-dim">{t("des équipes")}</span>
                      </span>
                    )}
                  </div>
                </li>
              )}
              {added > 0 && (
                <li>
                  <Link href="/status" className="tile group flex items-center gap-3 px-3.5 py-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-series-a/30 bg-series-a/10 text-series-a">{Glyph.users("h-5 w-5")}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-dim">{t("Gouverneurs ajoutés · 24 h")}</span>
                      <span className="block truncate font-semibold text-ink group-hover:text-gold">{t("La base grandit chaque jour")}</span>
                    </span>
                    <span className="num shrink-0 font-bold text-gold">+{formatCount(added, tag)}</span>
                  </Link>
                </li>
              )}
            </ul>
          </aside>
        </div>
      </section>

      <MyKingdomHome />

      <RecentPlayers />

      {milestones.length > 0 && (
        <Card title={t("Prochains rendez-vous")} action={<Link href="/calendar" className="text-xs text-gold">{t("Calendrier")} →</Link>}>
          <Milestones items={milestones} scroll />
        </Card>
      )}

      {podium.length > 0 && (
        <section aria-labelledby="podium-title">
          <div className="mb-4 flex items-end justify-between">
            <h2 id="podium-title" className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-xl font-bold tracking-[0.06em]">
              <span className="text-gold">{Glyph.crown("h-5 w-5")}</span>
              {t("Les gouverneurs les plus puissants")}
            </h2>
            <Link href="/rankings" className="text-xs text-gold hover:underline">{t("Classements complets")} →</Link>
          </div>
          <ol className="grid grid-cols-3 gap-2 sm:gap-4">
            {podium.map((p, i) => {
              const m = MEDALS[i];
              return (
                <li key={p.id} className={i === 0 ? "order-2 -mt-2 sm:-mt-3" : i === 1 ? "order-1 mt-2 sm:mt-3" : "order-3 mt-2 sm:mt-3"}>
                  <Link
                    href={`/players/${p.id}`}
                    className={`group panel relative flex h-full flex-col items-center overflow-hidden px-2 pb-4 pt-5 text-center transition duration-300 hover:-translate-y-1 sm:px-4 sm:pb-5 sm:pt-6 ${m.glow}`}
                  >
                    {p.avatarUrl && (
                      <div aria-hidden className="pointer-events-none absolute -inset-8 bg-cover bg-center opacity-15 blur-2xl" style={{ backgroundImage: `url("${img(p.avatarUrl)}")` }} />
                    )}
                    <span className={`num absolute left-2 top-2 rounded-full px-1.5 py-0.5 text-[10px] font-black sm:left-3 sm:top-3 sm:px-2 sm:text-[11px] ${m.badge}`}>{t(m.label)}</span>
                    {i === 0 && <span className="relative -mb-1 text-gold drop-shadow-[0_0_12px_var(--gold)] animate-float">{Glyph.crown("h-5 w-5 sm:h-7 sm:w-7")}</span>}
                    <span className={`relative rounded-full ring-2 ring-offset-2 ring-offset-elev sm:ring-4 sm:ring-offset-4 ${m.ring}`}>
                      <span className="sm:hidden"><Avatar src={p.avatarUrl} name={p.nickname} size="md" /></span>
                      <span className="hidden sm:block"><Avatar src={p.avatarUrl} name={p.nickname} size="lg" /></span>
                    </span>
                    <span className="relative mt-3 max-w-full truncate text-sm font-bold text-ink group-hover:text-gold sm:mt-4 sm:text-lg">{p.nickname}</span>
                    {/* Pas de liens imbriqués : la carte entière est déjà un lien. */}
                    <span className="relative mt-1 flex flex-wrap items-center justify-center gap-1 text-[11px] sm:gap-2 sm:text-xs">
                      {p.alliance && <span className="font-semibold text-ink/80">[{p.alliance.tag}]</span>}
                      <span className="num rounded-md border border-gold/40 bg-gold/10 px-1.5 py-0.5 font-semibold text-gold">#{p.kingdomId}</span>
                    </span>
                    <span className="relative mt-2 text-base font-black text-gold sm:mt-3 sm:text-2xl">{formatPower(p.power)}</span>
                    <span className="relative text-[10px] uppercase tracking-[0.18em] text-dim">{t("puissance")}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card title={t("Top gouverneurs")} className="lg:col-span-3" action={<Link href="/rankings" className="text-xs text-gold">{t("Classements")} →</Link>}>
          {players.length === 0 ? (
            <Empty>{t("Aucun joueur indexé pour l'instant.")}</Empty>
          ) : (
            <table className="w-full text-sm">
              <thead><tr><th className={th}>#</th><th className={th}>{t("Joueur")}</th><th className={`${th} hidden sm:table-cell`}>{t("Royaume")}</th><th className={`${th} text-right`}>{t("Puissance")}</th></tr></thead>
              <tbody>
                {players.map((p, i) => (
                  <tr key={p.id} className={trow}>
                    <td className={`${td} num w-8 ${i < 3 ? "font-bold text-gold" : "text-dim"}`}>{i + 1}</td>
                    <td className={`${td} max-w-0 sm:max-w-none`}><PlayerCell p={p} /></td>
                    <td className={`${td} hidden sm:table-cell`}><KingdomBadge id={p.kingdomId} /></td>
                    <td className={`${td} w-32 text-right`}>
                      <span className="num block">{formatPower(p.power)}</span>
                      <span className="mt-1 block h-1 rounded-full bg-line/70" aria-hidden>
                        <span className="ml-auto block h-1 rounded-full bg-series-a" style={{ width: `${(Number(p.power ?? 0) / maxPower) * 100}%` }} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card title={t("Royaumes les plus puissants")} action={<Link href="/kingdoms" className="text-xs text-gold">{t("Tout voir")} →</Link>}>
            {topKingdoms.length === 0 ? (
              <Empty>{t("Aucun royaume indexé.")}</Empty>
            ) : (
              <ol className="space-y-2.5 text-sm">
                {topKingdoms.map((k, i) => (
                  <li key={k.kingdomId} className="grid grid-cols-[1.25rem_3.75rem_1fr_auto] items-center gap-3">
                    <span className={`num text-xs ${i < 3 ? "font-bold text-gold" : "text-dim"}`}>{i + 1}</span>
                    <KingdomBadge id={k.kingdomId} />
                    <span className="h-2 rounded-full bg-line/70" aria-hidden>
                      <span className="block h-2 rounded-full bg-series-a" style={{ width: `${(Number(k.totalPower) / maxKingdom) * 100}%` }} />
                    </span>
                    <span className="num text-right">{formatPower(k.totalPower)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card title={t("En forte progression · 7 j")}>
            {growth.length === 0 ? <Empty>{t("Pas encore assez d'historique.")}</Empty> : (
              <ol className="space-y-2.5 text-sm">
                {growth.map((g) => (
                  <li key={g.kingdomId} className="grid grid-cols-[3.75rem_1fr_auto_3rem] items-center gap-3">
                    <KingdomBadge id={g.kingdomId} />
                    <span className="h-2 rounded-full bg-line/70" aria-hidden>
                      <span className="block h-2 rounded-full bg-series-a" style={{ width: `${(Number(g.gain) / maxGain) * 100}%` }} />
                    </span>
                    <span className="num text-ink">+{formatPower(g.gain)}</span>
                    <span className="num text-right text-xs text-dim">{g.pct != null ? `+${formatPercent(g.pct, 0, tag)}` : ""}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>

      <section aria-labelledby="moves-title">
        <div className="mb-4 flex items-end justify-between">
          <h2 id="moves-title" className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-xl font-bold tracking-[0.06em]">
            <span className="text-gold">{Glyph.arrows("h-5 w-5")}</span>
            {t("Derniers transferts")}
          </h2>
          <Link href="/transfers" className="text-xs text-gold hover:underline">{t("Tout voir")} →</Link>
        </div>
        {transfers.length === 0 ? (
          <Empty>{t("Aucun transfert détecté.")}</Empty>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {transfers.map((tr, i) => (
              <li key={tr.id} className={i >= 4 ? "hidden sm:block" : undefined}>
                <Link href={`/players/${tr.player.id}`} className="tile group flex h-full items-center gap-3 px-4 py-3 sm:flex-col sm:items-stretch sm:py-3.5">
                  <span className="flex min-w-0 flex-1 items-center gap-2.5 sm:flex-none">
                    <Avatar src={tr.player.avatarUrl} name={tr.player.nickname} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink group-hover:text-gold">{tr.player.nickname}</span>
                      <span className="block text-xs text-dim">{ago(tr.detectedAt, now, t)}{tr.player.power != null && ` · ${formatPower(tr.player.power)}`}</span>
                    </span>
                  </span>
                  <span className="num flex shrink-0 items-center gap-2 text-sm font-semibold">
                    <span className="rounded-md border border-line bg-bg/50 px-2 py-0.5 text-dim">#{tr.fromKingdomId}</span>
                    <span className="hidden h-px flex-1 bg-gradient-to-r from-line via-gold/60 to-gold sm:block" aria-hidden />
                    <span className="text-gold" aria-hidden>→</span>
                    <span className="rounded-md border border-gold/40 bg-gold/10 px-2 py-0.5 text-gold">#{tr.toKingdomId}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
