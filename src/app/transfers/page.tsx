import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Countdown } from "@/components/countdown";
import { DataTable, type Column } from "@/components/data-table";
import { Glyph } from "@/components/glyphs";
import { KingdomPicker } from "@/components/my-kingdom";
import { TransferCheck } from "@/components/transfer-check";
import { Card, Empty, KingdomBadge } from "@/components/ui";
import { formatPower } from "@/lib/format";
import { getRecentTransfers, getTransferFlows } from "@/lib/queries";
import { getKingdomTransfers, getTransferContext, groupOf, tierLabel } from "@/lib/transfer-hub";
import { nowMs } from "@/lib/time";
import { netTransfers } from "@/lib/transfers";
import { getT } from "@/i18n/server";
import { msg, type T } from "@/i18n/translate";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Transferts") };
}

const COLUMNS: Column[] = [
  { key: "player", label: msg("Joueur"), kind: "player" },
  { key: "from", label: msg("Départ"), kind: "kingdom" },
  { key: "to", label: msg("Arrivée"), kind: "kingdom" },
  { key: "power", label: msg("Puissance"), kind: "power" },
  { key: "date", label: msg("Détecté le"), kind: "date", wide: true },
];

const fmtCap = (v: number | null) => (v == null ? "—" : formatPower(v));
const signed = (v: number) => (v === 0 ? "0" : `${v > 0 ? "+" : "−"}${formatPower(Math.abs(v))}`);

function FlowList({ items, sign, t }: { items: { kingdomId: number; incoming: number; outgoing: number; netPower: number }[]; sign: 1 | -1; t: T }) {
  if (items.length === 0) return <p className="text-sm text-dim">{t("Rien sur la période.")}</p>;
  const max = Math.max(...items.map((f) => Math.abs(f.netPower)), 1);
  return (
    <ul className="space-y-2 text-sm">
      {items.map((f) => (
        <li key={f.kingdomId} className="grid grid-cols-[4rem_1fr_5.5rem] items-center gap-3">
          <span><KingdomBadge id={f.kingdomId} href={`/transfers?kid=${f.kingdomId}`} /></span>
          <span className="h-2 overflow-hidden rounded-full bg-elev-2">
            <span className={`block h-full rounded-full ${sign > 0 ? "bg-good" : "bg-critical"}`} style={{ width: `${(Math.abs(f.netPower) / max) * 100}%` }} />
          </span>
          <span className="num text-right" title={t("{in} arrivées · {out} départs", { in: f.incoming, out: f.outgoing })}>
            <span className={sign > 0 ? "text-good" : "text-critical"}>{signed(sign * Math.abs(f.netPower))}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="tile p-4">
      <p className="text-[11px] uppercase tracking-[0.18em] text-dim">{label}</p>
      <p className="num mt-1 text-2xl font-black sm:text-3xl">{value}</p>
      {hint && <p className="text-xs text-dim">{hint}</p>}
    </div>
  );
}

export default async function TransfersPage({ searchParams }: { searchParams: Promise<{ k?: string; kid?: string }> }) {
  await connection();
  const sp = await searchParams;
  if (sp.k && !sp.kid) redirect(`/transfers?kid=${encodeURIComponent(sp.k)}`);
  const kid = sp.kid && /^\d{1,5}$/.test(sp.kid) && Number(sp.kid) > 0 ? Number(sp.kid) : null;

  const [ctx, flows, recentRaw] = await Promise.all([getTransferContext(), getTransferFlows(30, 8), getRecentTransfers(1000)]);
  const mine = kid ? await getKingdomTransfers(kid, ctx.event, ctx.groups) : null;
  const recent = netTransfers(recentRaw);
  const now = nowMs();
  const last30 = recent.filter((t) => t.detectedAt.getTime() > now - 30 * 86_400_000).length;
  const windowOpen = ctx.current?.windowTo ? ctx.current.windowTo.getTime() > now : false;
  const list = mine ? mine.moves : recent;
  const { t, tag } = await getT();
  const dayFmt = new Intl.DateTimeFormat(tag, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="space-y-8">
      {/* Bandeau */}
      <section className="relative overflow-hidden rounded-3xl border border-line bg-elev px-5 py-9 sm:px-10">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-28 left-1/3 h-64 w-64 rounded-full bg-gold/10 blur-3xl" />
          <span className="absolute -right-10 top-1/2 hidden -translate-y-1/2 text-gold/[0.06] md:block">{Glyph.arrows("h-72 w-72")}</span>
        </div>
        <div className="relative grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">{t("Mouvements entre royaumes")}</p>
            <h1 className="mt-3 font-[family-name:var(--font-display)] text-4xl font-black tracking-wide sm:text-6xl">
              <span className="gold-text animate-sheen">{t("Transferts")}</span>
            </h1>
            <p className="mt-3 max-w-xl text-dim">{t("Fenêtres de transfert, groupes et plafonds de puissance, Transfer Score des royaumes et gouverneurs qui changent de camp.")}</p>
            {ctx.current && (
              <p className={`mt-4 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${windowOpen ? "border-good/40 bg-good/10 text-good" : "border-line text-dim"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${windowOpen ? "animate-pulse bg-good" : "bg-dim"}`} />
                {windowOpen
                  ? t("Fenêtre n°{n} ouverte jusqu'au {date}", { n: ctx.current.number, date: dayFmt.format(ctx.current.windowTo!) })
                  : t("Dernier événement : n°{n} du {date}", { n: ctx.current.number, date: dayFmt.format(ctx.current.date) })}
              </p>
            )}
          </div>
          {ctx.next && (
            <div className="rounded-3xl border border-gold/30 bg-bg/60 p-6 text-center backdrop-blur-md">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold">{t("Événement de transfert n°{n}", { n: ctx.next.number })}</p>
              <div className="mt-3 flex justify-center"><Countdown to={ctx.next.date.toISOString()} /></div>
              <p className="mt-3 text-xs text-dim">
                {dayFmt.format(ctx.next.date)}{ctx.next.totalGroups ? ` · ${t("{n} groupes", { n: ctx.next.totalGroups })}` : ""}{ctx.next.announced ? ` · ${t("annoncé")}` : ` · ${t("date estimée")}`}
              </p>
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Groupes de transfert")} value={ctx.groups.length || "—"} hint={ctx.event ? t("événement n°{n}", { n: ctx.event }) : undefined} />
        <Stat label={t("Royaumes concernés")} value={ctx.groups.reduce((s, g) => s + g.kingdoms, 0).toLocaleString(tag)} />
        <Stat label={t("Plafond le plus haut")} value={fmtCap(Math.max(0, ...ctx.groups.map((g) => g.capOrdinary ?? 0)) || null)} hint={t("royaume ordinaire, groupe 1")} />
        <Stat label={t("Transferts détectés")} value={last30.toLocaleString(tag)} hint={t("30 derniers jours, joueurs suivis")} />
      </div>

      {/* Ton royaume */}
      <section className="panel space-y-5 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold">{kid ? t("Royaume #{id}", { id: kid }) : t("Ton royaume")}</h2>
          <KingdomPicker key={kid ?? 0} current={kid} />
        </div>
        {!kid ? (
          <Empty>{t("Choisis ton royaume : son groupe de transfert, ses plafonds, son Transfer Score et ses arrivées et départs.")}</Empty>
        ) : !mine?.group ? (
          <Empty>{t("Le royaume #{id} n'est dans aucun groupe de l'événement en cours.", { id: kid })}</Empty>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label={t("Groupe")} value={mine.group.group} hint={t("royaumes #{min} à #{max}", { min: mine.group.minKingdom, max: mine.group.maxKingdom })} />
              <Stat label={t("Plafond d'arrivée")} value={fmtCap(mine.group.capOrdinary)} hint={t("royaume « leading » : {cap}", { cap: fmtCap(mine.group.capLeading) })} />
              <Stat
                label="Transfer Score"
                value={mine.score?.top100 != null ? formatPower(mine.score.top100) : "—"}
                hint={mine.score?.rankGroup ? <>{t("#{rank} du groupe sur {n}", { rank: mine.score.rankGroup, n: mine.group.kingdoms })}{mine.score.rankGlobal ? ` · ${t("#{rank} au total", { rank: mine.score.rankGlobal })}` : ""}</> : t("somme du top 100")}
              />
              <Stat
                label={t("Solde 30 jours")}
                value={<span className={mine.stats.netPower >= 0 ? "text-good" : "text-critical"}>{signed(mine.stats.netPower)}</span>}
                hint={`${mine.stats.arrivals > 1 ? t("{n} arrivées", { n: mine.stats.arrivals }) : t("{n} arrivée", { n: mine.stats.arrivals })} · ${mine.stats.departures > 1 ? t("{n} départs", { n: mine.stats.departures }) : t("{n} départ", { n: mine.stats.departures })}`}
              />
            </div>
            {mine.group.tier && <p className="text-xs text-dim">{t("Palier de contenu du groupe :")} <span className="text-ink">{tierLabel(mine.group.tier, t)}</span>.</p>}

            {mine.groupTop.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold">{t("Les royaumes les plus forts du groupe")}</h3>
                <p className="mb-3 text-xs text-dim">{t("Classés par Transfer Score (somme du top 100). Le jeu désigne les royaumes « leading » avec une pondération qui peut changer l'ordre.")}</p>
                <ol className="grid gap-2 sm:grid-cols-2">
                  {mine.groupTop.map((g, i) => {
                    const max = mine.groupTop[0].top100 ?? 1;
                    return (
                      <li key={g.kingdomId} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${g.kingdomId === kid ? "border-gold/50 bg-gold/10" : "border-line-soft bg-bg/30"}`}>
                        <span className="num w-5 text-right text-xs text-dim">{i + 1}</span>
                        <Link href={`/transfers?kid=${g.kingdomId}`} className="num font-semibold hover:text-gold">#{g.kingdomId}</Link>
                        <span className="h-1.5 flex-1 rounded-full bg-elev-2"><span className="block h-full rounded-full bg-gold/70" style={{ width: `${((g.top100 ?? 0) / max) * 100}%` }} /></span>
                        <span className="num text-sm">{g.top100 != null ? formatPower(g.top100) : "—"}</span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}
          </>
        )}
      </section>

      {/* Calculateur */}
      {ctx.groups.length > 0 && (
        <Card title={t("Puis-je transférer ?")}>
          <p className="mb-4 text-sm text-dim">{t("On ne peut rejoindre qu'un royaume de son groupe, avec une puissance sous le plafond du royaume visé.")}</p>
          <TransferCheck groups={ctx.groups} defaultFrom={kid} />
        </Card>
      )}

      {/* Groupes */}
      {ctx.groups.length > 0 && (
        <Card title={t("Groupes de l'événement n°{n}", { n: ctx.event ?? "?" })}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-[0.12em] text-dim">
                  <th className="py-2 pr-3">{t("Groupe")}</th><th className="px-3 py-2">{t("Royaumes")}</th><th className="px-3 py-2 text-right">{t("Plafond ordinaire")}</th><th className="px-3 py-2 text-right">{t("Plafond leading")}</th><th className="px-3 py-2">{t("Palier")}</th><th className="py-2 pl-3 text-right">{t("Transferts")}</th>
                </tr>
              </thead>
              <tbody>
                {ctx.groups.map((g) => {
                  const on = kid != null && groupOf([g], kid) != null;
                  return (
                    <tr key={g.group} className={`border-t border-line-soft ${on ? "bg-gold/10" : ""}`}>
                      <td className="py-2 pr-3 font-semibold">{on && <span className="mr-1 text-gold">★</span>}{g.group}</td>
                      <td className="num px-3 py-2">#{g.minKingdom} → #{g.maxKingdom} <span className="text-xs text-dim">({g.kingdoms})</span></td>
                      <td className="num px-3 py-2 text-right">{fmtCap(g.capOrdinary)}</td>
                      <td className="num px-3 py-2 text-right text-dim">{fmtCap(g.capLeading)}</td>
                      <td className="px-3 py-2 text-dim">{tierLabel(g.tier, t) ?? "—"}</td>
                      <td className="num py-2 pl-3 text-right">{g.transfers?.toLocaleString(tag) ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Mouvements détectés */}
      {!kid && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card title={t("Ils se renforcent · 30 j")}><FlowList items={flows.gainers} sign={1} t={t} /></Card>
          <Card title={t("Ils se vident · 30 j")}><FlowList items={flows.losers} sign={-1} t={t} /></Card>
        </div>
      )}

      <Card title={kid ? t("Arrivées et départs de #{id} (90 j)", { id: kid }) : t("Derniers transferts détectés ({n})", { n: list.length })}>
        {list.length === 0 ? (
          <Empty>{kid ? t("Aucun transfert détecté pour ce royaume.") : t("Aucun transfert détecté.")}</Empty>
        ) : (
          <DataTable
            columns={COLUMNS.map((c) => ({ ...c, label: t(c.label) }))}
            rows={list.map((x) => ({
              player: { id: x.player.id, nickname: x.player.nickname, avatarUrl: x.player.avatarUrl },
              from: x.fromKingdomId,
              to: x.toKingdomId,
              power: x.powerAtTransfer != null ? Number(x.powerAtTransfer) : null,
              date: x.detectedAt.toISOString(),
            }))}
            initialSort={{ key: "date", desc: true }}
            pageSize={25}
            facet={kid ? undefined : { key: "to", label: t("Arrivée") }}
            placeholder={t("Pseudo, ID ou royaume…")}
            rank={false}
          />
        )}
        <p className="mt-3 text-xs text-dim">{t("Détectés quand un gouverneur suivi change de royaume entre deux relevés. Les allers-retours de détection sont fusionnés.")}</p>
      </Card>
    </div>
  );
}
