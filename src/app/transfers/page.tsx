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

export const metadata = { title: "Transferts" };

const COLUMNS: Column[] = [
  { key: "player", label: "Joueur", kind: "player" },
  { key: "from", label: "Départ", kind: "kingdom" },
  { key: "to", label: "Arrivée", kind: "kingdom" },
  { key: "power", label: "Puissance", kind: "power" },
  { key: "date", label: "Détecté le", kind: "date", wide: true },
];

const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const fmtCap = (v: number | null) => (v == null ? "—" : formatPower(v));
const signed = (v: number) => (v === 0 ? "0" : `${v > 0 ? "+" : "−"}${formatPower(Math.abs(v))}`);

function FlowList({ items, sign }: { items: { kingdomId: number; incoming: number; outgoing: number; netPower: number }[]; sign: 1 | -1 }) {
  if (items.length === 0) return <p className="text-sm text-dim">Rien sur la période.</p>;
  const max = Math.max(...items.map((f) => Math.abs(f.netPower)), 1);
  return (
    <ul className="space-y-2 text-sm">
      {items.map((f) => (
        <li key={f.kingdomId} className="grid grid-cols-[4rem_1fr_5.5rem] items-center gap-3">
          <span><KingdomBadge id={f.kingdomId} href={`/transfers?kid=${f.kingdomId}`} /></span>
          <span className="h-2 overflow-hidden rounded-full bg-elev-2">
            <span className={`block h-full rounded-full ${sign > 0 ? "bg-good" : "bg-critical"}`} style={{ width: `${(Math.abs(f.netPower) / max) * 100}%` }} />
          </span>
          <span className="num text-right" title={`${f.incoming} arrivées · ${f.outgoing} départs`}>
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
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">Mouvements entre royaumes</p>
            <h1 className="mt-3 font-[family-name:var(--font-display)] text-4xl font-black tracking-wide sm:text-6xl">
              <span className="gold-text animate-sheen">Transferts</span>
            </h1>
            <p className="mt-3 max-w-xl text-dim">Fenêtres de transfert, groupes et plafonds de puissance, Transfer Score des royaumes et gouverneurs qui changent de camp.</p>
            {ctx.current && (
              <p className={`mt-4 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${windowOpen ? "border-good/40 bg-good/10 text-good" : "border-line text-dim"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${windowOpen ? "animate-pulse bg-good" : "bg-dim"}`} />
                {windowOpen
                  ? `Fenêtre n°${ctx.current.number} ouverte jusqu'au ${dayFmt.format(ctx.current.windowTo!)}`
                  : `Dernier événement : n°${ctx.current.number} du ${dayFmt.format(ctx.current.date)}`}
              </p>
            )}
          </div>
          {ctx.next && (
            <div className="rounded-3xl border border-gold/30 bg-bg/60 p-6 text-center backdrop-blur-md">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold">Événement de transfert n°{ctx.next.number}</p>
              <div className="mt-3 flex justify-center"><Countdown to={ctx.next.date.toISOString()} /></div>
              <p className="mt-3 text-xs text-dim">
                {dayFmt.format(ctx.next.date)}{ctx.next.totalGroups ? ` · ${ctx.next.totalGroups} groupes` : ""}{ctx.next.announced ? " · annoncé" : " · date estimée"}
              </p>
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Groupes de transfert" value={ctx.groups.length || "—"} hint={ctx.event ? `événement n°${ctx.event}` : undefined} />
        <Stat label="Royaumes concernés" value={ctx.groups.reduce((s, g) => s + g.kingdoms, 0).toLocaleString("fr-FR")} />
        <Stat label="Plafond le plus haut" value={fmtCap(Math.max(0, ...ctx.groups.map((g) => g.capOrdinary ?? 0)) || null)} hint="royaume ordinaire, groupe 1" />
        <Stat label="Transferts détectés" value={last30.toLocaleString("fr-FR")} hint="30 derniers jours, joueurs suivis" />
      </div>

      {/* Ton royaume */}
      <section className="panel space-y-5 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold">{kid ? `Royaume #${kid}` : "Ton royaume"}</h2>
          <KingdomPicker key={kid ?? 0} current={kid} />
        </div>
        {!kid ? (
          <Empty>Choisis ton royaume : son groupe de transfert, ses plafonds, son Transfer Score et ses arrivées et départs.</Empty>
        ) : !mine?.group ? (
          <Empty>Le royaume #{kid} n&apos;est dans aucun groupe de l&apos;événement en cours.</Empty>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Groupe" value={mine.group.group} hint={<>royaumes #{mine.group.minKingdom} à #{mine.group.maxKingdom}</>} />
              <Stat label="Plafond d'arrivée" value={fmtCap(mine.group.capOrdinary)} hint={<>royaume « leading » : {fmtCap(mine.group.capLeading)}</>} />
              <Stat
                label="Transfer Score"
                value={mine.score?.top100 != null ? formatPower(mine.score.top100) : "—"}
                hint={mine.score?.rankGroup ? <>{mine.score.rankGroup}ᵉ du groupe sur {mine.group.kingdoms}{mine.score.rankGlobal ? ` · ${mine.score.rankGlobal}ᵉ au total` : ""}</> : "somme du top 100"}
              />
              <Stat
                label="Solde 30 jours"
                value={<span className={mine.stats.netPower >= 0 ? "text-good" : "text-critical"}>{signed(mine.stats.netPower)}</span>}
                hint={<>{mine.stats.arrivals} arrivée{mine.stats.arrivals > 1 ? "s" : ""} · {mine.stats.departures} départ{mine.stats.departures > 1 ? "s" : ""}</>}
              />
            </div>
            {mine.group.tier && <p className="text-xs text-dim">Palier de contenu du groupe : <span className="text-ink">{tierLabel(mine.group.tier)}</span>.</p>}

            {mine.groupTop.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold">Les royaumes les plus forts du groupe</h3>
                <p className="mb-3 text-xs text-dim">Classés par Transfer Score (somme du top 100). Le jeu désigne les royaumes « leading » avec une pondération qui peut changer l&apos;ordre.</p>
                <ol className="grid gap-2 sm:grid-cols-2">
                  {mine.groupTop.map((t, i) => {
                    const max = mine.groupTop[0].top100 ?? 1;
                    return (
                      <li key={t.kingdomId} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${t.kingdomId === kid ? "border-gold/50 bg-gold/10" : "border-line-soft bg-bg/30"}`}>
                        <span className="num w-5 text-right text-xs text-dim">{i + 1}</span>
                        <Link href={`/transfers?kid=${t.kingdomId}`} className="num font-semibold hover:text-gold">#{t.kingdomId}</Link>
                        <span className="h-1.5 flex-1 rounded-full bg-elev-2"><span className="block h-full rounded-full bg-gold/70" style={{ width: `${((t.top100 ?? 0) / max) * 100}%` }} /></span>
                        <span className="num text-sm">{t.top100 != null ? formatPower(t.top100) : "—"}</span>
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
        <Card title="Puis-je transférer ?">
          <p className="mb-4 text-sm text-dim">On ne peut rejoindre qu&apos;un royaume de son groupe, avec une puissance sous le plafond du royaume visé.</p>
          <TransferCheck groups={ctx.groups} defaultFrom={kid} />
        </Card>
      )}

      {/* Groupes */}
      {ctx.groups.length > 0 && (
        <Card title={`Groupes de l'événement n°${ctx.event}`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-[0.12em] text-dim">
                  <th className="py-2 pr-3">Groupe</th><th className="px-3 py-2">Royaumes</th><th className="px-3 py-2 text-right">Plafond ordinaire</th><th className="px-3 py-2 text-right">Plafond leading</th><th className="px-3 py-2">Palier</th><th className="py-2 pl-3 text-right">Transferts</th>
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
                      <td className="px-3 py-2 text-dim">{tierLabel(g.tier) ?? "—"}</td>
                      <td className="num py-2 pl-3 text-right">{g.transfers?.toLocaleString("fr-FR") ?? "—"}</td>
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
          <Card title="Ils se renforcent · 30 j"><FlowList items={flows.gainers} sign={1} /></Card>
          <Card title="Ils se vident · 30 j"><FlowList items={flows.losers} sign={-1} /></Card>
        </div>
      )}

      <Card title={kid ? `Arrivées et départs de #${kid} (90 j)` : `Derniers transferts détectés (${list.length})`}>
        {list.length === 0 ? (
          <Empty>Aucun transfert détecté{kid ? " pour ce royaume" : ""}.</Empty>
        ) : (
          <DataTable
            columns={COLUMNS}
            rows={list.map((t) => ({
              player: { id: t.player.id, nickname: t.player.nickname, avatarUrl: t.player.avatarUrl },
              from: t.fromKingdomId,
              to: t.toKingdomId,
              power: t.powerAtTransfer != null ? Number(t.powerAtTransfer) : null,
              date: t.detectedAt.toISOString(),
            }))}
            initialSort={{ key: "date", desc: true }}
            pageSize={25}
            facet={kid ? undefined : { key: "to", label: "Arrivée" }}
            placeholder="Pseudo, ID ou royaume…"
            rank={false}
          />
        )}
        <p className="mt-3 text-xs text-dim">Détectés quand un gouverneur suivi change de royaume entre deux relevés. Les allers-retours de détection sont fusionnés.</p>
      </Card>
    </div>
  );
}
