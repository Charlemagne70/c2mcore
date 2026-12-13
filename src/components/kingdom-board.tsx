"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { setMyKingdom, useMyKingdom } from "@/components/my-kingdom";
import { formatPercent, formatPower } from "@/lib/format";
import type { KingdomBoardRow as R } from "@/lib/queries";
import { useLocale, useT } from "@/i18n/client";
import { msg, type T } from "@/i18n/translate";

const METRICS = {
  power: { label: msg("Puissance"), get: (r: R) => r.power },
  top100: { label: msg("Top 100"), get: (r: R) => r.top100 },
  gain: { label: msg("Progression 7 j"), get: (r: R) => r.gain },
  pct: { label: msg("Progression %"), get: (r: R) => r.pct },
  kills: { label: msg("Kills"), get: (r: R) => r.kills },
  elo: { label: msg("Elo KvK"), get: (r: R) => r.elo },
} as const;
type Metric = keyof typeof METRICS;

const MONTH = 30.44 * 86_400_000;
const AGES = {
  all: { label: msg("Tous les âges"), test: () => true },
  lt6: { label: msg("< 6 mois"), test: (m: number) => m < 6 },
  "6-12": { label: msg("6–12 mois"), test: (m: number) => m >= 6 && m < 12 },
  "12-18": { label: msg("12–18 mois"), test: (m: number) => m >= 12 && m < 18 },
  gt18: { label: msg("18 mois et +"), test: (m: number) => m >= 18 },
} as const;
type Age = keyof typeof AGES | "mine";

const PAGE = 50;

function ageLabel(opened: number | null, now: number, t: T) {
  if (opened == null) return null;
  const m = Math.floor((now - opened) / MONTH);
  if (m < 1) return t("ouvert ce mois-ci");
  if (m < 12) return t("{n} mois", { n: m });
  const y = Math.floor(m / 12);
  const years = y > 1 ? t("{n} ans", { n: y }) : t("{n} an", { n: y });
  return m % 12 ? `${years} ${t("{n} mois", { n: m % 12 })}` : years;
}

function RankMove({ r }: { r: R }) {
  const t = useT();
  if (r.prevRank == null || r.prevRank === r.rank) return <span className="text-[10px] text-dim/60">=</span>;
  const up = r.prevRank > r.rank;
  return (
    <span className={`num text-[10px] font-semibold ${up ? "text-good" : "text-critical"}`} title={t("il y a 7 jours : #{rank}", { rank: r.prevRank })}>
      {up ? "▲" : "▼"}{Math.abs(r.prevRank - r.rank)}
    </span>
  );
}

function fmt(m: Metric, v: number | null, tag: string) {
  if (v == null) return "—";
  if (m === "pct") return `${v >= 0 ? "+" : ""}${formatPercent(v, 0, tag)}`;
  if (m === "gain") return `${v >= 0 ? "+" : ""}${formatPower(v)}`;
  if (m === "elo") return Math.round(v).toLocaleString(tag);
  return formatPower(v);
}

/** Carte « mon royaume » : rangs par critère et voisins immédiats au classement. */
function MyKingdomCard({ rows, mine, now, onLocate }: { rows: R[]; mine: number; now: number; onLocate: () => void }) {
  const t = useT();
  const { tag } = useLocale();
  const me = rows.find((r) => r.id === mine);
  const rankBy = useMemo(() => {
    const out = {} as Record<Metric, number | null>;
    for (const k of Object.keys(METRICS) as Metric[]) {
      const v = me ? METRICS[k].get(me) : null;
      out[k] = v == null ? null : rows.filter((r) => (METRICS[k].get(r) ?? -Infinity) > v).length + 1;
    }
    return out;
  }, [rows, me]);
  if (!me) return null;
  const above = rows.find((r) => r.rank === me.rank - 1);
  const below = rows.find((r) => r.rank === me.rank + 1);
  return (
    <section className="panel relative mb-6 overflow-hidden px-5 py-5 sm:px-6">
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-gold/10 blur-3xl" />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">★ {t("Mon royaume")}</p>
          <div className="mt-1 flex items-baseline gap-3">
            <Link href={`/kingdoms/${me.id}`} className="font-[family-name:var(--font-display)] text-3xl font-bold text-ink hover:text-gold">#{me.id}</Link>
            <span className="num text-lg font-bold text-gold">{me.rank}<span className="text-sm text-dim"> / {rows.length.toLocaleString(tag)}</span></span>
            <RankMove r={me} />
          </div>
          <p className="mt-1 text-xs text-dim">{ageLabel(me.opened, now, t) ?? t("âge inconnu")} · {t("{n} joueurs", { n: me.players.toLocaleString(tag) })}{me.active != null && ` · ${t("{n} actifs", { n: me.active.toLocaleString(tag) })}`}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onLocate} className="btn-gold h-9 rounded-lg px-3 text-xs">{t("Voir dans le classement")}</button>
          <button onClick={() => setMyKingdom(null)} className="h-9 rounded-lg border border-line px-3 text-xs text-dim hover:text-ink">{t("Changer")}</button>
        </div>
      </div>
      <dl className="relative mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {(Object.keys(METRICS) as Metric[]).map((k) => (
          <div key={k} className="tile px-3 py-2.5">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-dim">{t(METRICS[k].label)}</dt>
            <dd className="num mt-0.5 font-bold text-ink">{fmt(k, METRICS[k].get(me), tag)}</dd>
            <dd className="num text-[11px] text-gold">{rankBy[k] != null ? `#${rankBy[k]}` : "—"}</dd>
          </div>
        ))}
      </dl>
      <div className="relative mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-dim">
        <span>KvK : <span className="num font-semibold text-ink">{t("{w}V–{l}D", { w: me.wins, l: me.games - me.wins })}</span>{me.games > 0 && ` (${Math.round((me.wins / me.games) * 100)} %)`}</span>
        {above && <span>{t("Devant :")} <Link href={`/kingdoms/${above.id}`} className="font-semibold text-gold hover:underline">#{above.id}</Link> {t("à")} <span className="num text-ink">{formatPower(above.power - me.power)}</span></span>}
        {below && <span>{t("Derrière :")} <Link href={`/kingdoms/${below.id}`} className="font-semibold text-gold hover:underline">#{below.id}</Link> {t("à")} <span className="num text-ink">{formatPower(me.power - below.power)}</span></span>}
      </div>
    </section>
  );
}

/** Classement interactif des royaumes : critère, tranche d'âge, recherche, mon royaume. */
export function KingdomBoard({ rows, now }: { rows: R[]; now: number }) {
  const mine = useMyKingdom();
  const t = useT();
  const { tag } = useLocale();
  const [metric, setMetric] = useState<Metric>("power");
  const [age, setAge] = useState<Age>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [flash, setFlash] = useState<number | null>(null);

  const me = mine ? rows.find((r) => r.id === mine) : undefined;
  const sorted = useMemo(() => {
    const get = METRICS[metric].get;
    const byAge = (r: R) => {
      if (age === "all") return true;
      if (r.opened == null) return false;
      const m = (now - r.opened) / MONTH;
      if (age === "mine") return me?.opened != null && Math.abs(r.opened! - me.opened) <= 45 * 86_400_000;
      return AGES[age].test(m);
    };
    return rows.filter(byAge).sort((a, b) => (get(b) ?? -Infinity) - (get(a) ?? -Infinity));
  }, [rows, metric, age, me, now]);

  const digits = q.replace(/\D/g, "");
  const shown = digits ? sorted.filter((r) => String(r.id).startsWith(digits)) : sorted;
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const slice = shown.slice(cur * PAGE, cur * PAGE + PAGE);
  const max = Math.max(1, ...sorted.slice(0, 1).map((r) => METRICS[metric].get(r) ?? 0));
  const position = new Map(sorted.map((r, i) => [r.id, i + 1]));

  const locate = () => {
    if (!mine) return;
    setQ("");
    const i = sorted.findIndex((r) => r.id === mine);
    if (i < 0) {
      setAge("all");
      setPage(Math.floor((rows.filter((r) => (METRICS[metric].get(r) ?? -Infinity) > (me ? METRICS[metric].get(me) ?? -Infinity : 0)).length) / PAGE));
    } else setPage(Math.floor(i / PAGE));
    setFlash(mine);
    setTimeout(() => setFlash(null), 2500);
    setTimeout(() => document.getElementById(`k-${mine}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  };

  const th = "px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em]";
  const sortTh = (m: Metric, label: string, extra = "") => (
    <th className={`${th} ${extra} text-right`} aria-sort={metric === m ? "descending" : undefined}>
      <button onClick={() => { setMetric(m); setPage(0); }} className={metric === m ? "text-gold" : "text-dim hover:text-ink"}>
        {label}{metric === m && " ▾"}
      </button>
    </th>
  );

  return (
    <div>
      {mine ? (
        <MyKingdomCard rows={rows} mine={mine} now={now} onLocate={locate} />
      ) : null}

      <div className="panel px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <div className="-mx-1 flex gap-1 overflow-x-auto px-1">
            {(Object.keys(METRICS) as Metric[]).map((k) => (
              <button
                key={k}
                onClick={() => { setMetric(k); setPage(0); }}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${metric === k ? "border-gold bg-gold/15 text-gold" : "border-line text-dim hover:border-gold/50 hover:text-ink"}`}
              >
                {t(METRICS[k].label)}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(0); }}
            inputMode="numeric"
            placeholder={t("N° de royaume…")}
            aria-label={t("Chercher un royaume")}
            className="h-9 w-40 rounded-lg border border-line bg-bg/70 px-3 text-sm placeholder:text-dim focus:border-gold focus:outline-none"
          />
          {digits && !mine && rows.some((r) => String(r.id) === digits) && (
            <button onClick={() => setMyKingdom(Number(digits))} className="h-9 rounded-lg border border-gold/50 px-3 text-xs font-semibold text-gold hover:bg-gold/10">★ {t("C'est mon royaume")}</button>
          )}
          <select
            value={age}
            onChange={(e) => { setAge(e.target.value as Age); setPage(0); }}
            aria-label={t("Tranche d'âge")}
            className="h-9 rounded-lg border border-line bg-bg/70 px-2 text-sm text-ink focus:border-gold focus:outline-none"
          >
            {Object.entries(AGES).map(([k, a]) => <option key={k} value={k}>{t(a.label)}</option>)}
            {me?.opened != null && <option value="mine">{t("Même âge que #{id} (±45 j)", { id: me.id })}</option>}
          </select>
          <span className="ml-auto text-xs text-dim">{shown.length > 1 ? t("{n} royaumes", { n: shown.length.toLocaleString(tag) }) : t("{n} royaume", { n: shown.length.toLocaleString(tag) })}</span>
        </div>

        <div className="-mx-4 mt-4 overflow-x-auto sm:mx-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className={`${th} w-14 text-left text-dim`}>#</th>
                <th className={`${th} text-left text-dim`}>{t("Royaume")}</th>
                {sortTh("power", t("Puissance"))}
                {sortTh("gain", t("7 jours"))}
                {sortTh("top100", "Top 100")}
                {sortTh("kills", "Kills", "hidden md:table-cell")}
                {sortTh("elo", "KvK")}
                <th className={`${th} hidden text-right text-dim lg:table-cell`}>{t("Actifs")}</th>
              </tr>
            </thead>
            <tbody>
              {slice.map((r) => {
                const pos = position.get(r.id) ?? 0;
                const v = METRICS[metric].get(r);
                const isMe = r.id === mine;
                return (
                  <tr
                    key={r.id}
                    id={`k-${r.id}`}
                    className={`border-t border-line-soft transition-colors hover:bg-gold/[0.04] ${isMe ? "bg-gold/[0.08]" : ""} ${flash === r.id ? "animate-pulse" : ""}`}
                  >
                    <td className="px-3 py-2.5">
                      <span className={`num block font-semibold ${pos <= 3 ? "text-gold" : "text-dim"}`}>{pos}</span>
                      {metric === "power" && age === "all" && <RankMove r={r} />}
                    </td>
                    <td className="px-3 py-2.5">
                      <Link href={`/kingdoms/${r.id}`} className="group flex items-center gap-2">
                        <span className={`num inline-flex items-center rounded-md border px-1.5 py-0.5 text-xs font-bold ${isMe ? "border-gold bg-gold/25 text-gold-hi" : "border-gold/35 bg-gold/10 text-gold-hi group-hover:border-gold"}`}>#{r.id}</span>
                        {isMe && <span className="text-[10px] font-bold text-gold">★</span>}
                      </Link>
                      <span className="mt-0.5 block text-[11px] text-dim">{ageLabel(r.opened, now, t) ?? "—"}{r.alliances != null && ` · ${t("{n} alliances", { n: r.alliances })}`}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <span className={`num ${metric === "power" ? "font-semibold text-ink" : "text-ink/90"}`}>{formatPower(r.power)}</span>
                      {metric === "power" && <Bar v={v} max={max} />}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <span className={`num ${r.gain != null && r.gain < 0 ? "text-critical" : metric === "gain" || metric === "pct" ? "font-semibold text-ink" : "text-ink/90"}`}>{fmt("gain", r.gain, tag)}</span>
                      <span className="num block text-[11px] text-dim">{r.pct != null ? fmt("pct", r.pct, tag) : ""}</span>
                      {(metric === "gain" || metric === "pct") && <Bar v={v} max={max} />}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <span className={`num ${metric === "top100" ? "font-semibold text-ink" : "text-ink/90"}`}>{fmt("top100", r.top100, tag)}</span>
                      {metric === "top100" && <Bar v={v} max={max} />}
                    </td>
                    <td className="hidden px-3 py-2.5 text-right md:table-cell">
                      <span className={`num ${metric === "kills" ? "font-semibold text-ink" : "text-ink/90"}`}>{fmt("kills", r.kills, tag)}</span>
                      {metric === "kills" && <Bar v={v} max={max} />}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {r.games > 0 ? (
                        <>
                          <span className="num text-ink/90"><span className="text-good">{t("{n}V", { n: r.wins })}</span> – <span className="text-dim">{t("{n}D", { n: r.games - r.wins })}</span></span>
                          <span className={`num block text-[11px] ${metric === "elo" ? "font-semibold text-gold" : "text-dim"}`}>Elo {r.elo ?? "—"}</span>
                        </>
                      ) : <span className="text-dim">—</span>}
                    </td>
                    <td className="hidden px-3 py-2.5 text-right lg:table-cell">
                      <span className="num text-ink/90">{r.active?.toLocaleString(tag) ?? "—"}</span>
                      <span className="num block text-[11px] text-dim">/ {r.players.toLocaleString(tag)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {shown.length === 0 && <p className="py-8 text-center text-sm text-dim">{t("Aucun royaume ne correspond.")}</p>}

        {pages > 1 && (
          <div className="mt-4 flex items-center justify-between gap-2 text-sm">
            {mine && me ? <button onClick={locate} className="text-xs text-gold hover:underline">★ {t("Aller à #{id}", { id: mine })}</button> : <span />}
            <div className="flex items-center gap-2">
              <button disabled={cur === 0} onClick={() => setPage(0)} className="rounded-lg border border-line px-2.5 py-1 text-dim enabled:hover:border-gold enabled:hover:text-gold disabled:opacity-40" aria-label={t("Première page")}>«</button>
              <button disabled={cur === 0} onClick={() => setPage(cur - 1)} className="rounded-lg border border-line px-2.5 py-1 text-dim enabled:hover:border-gold enabled:hover:text-gold disabled:opacity-40" aria-label={t("Page précédente")}>←</button>
              <span className="num text-dim">{cur + 1} / {pages}</span>
              <button disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} className="rounded-lg border border-line px-2.5 py-1 text-dim enabled:hover:border-gold enabled:hover:text-gold disabled:opacity-40" aria-label={t("Page suivante")}>→</button>
            </div>
          </div>
        )}
        <p className="mt-3 text-[11px] text-dim">{t("▲▼ : places gagnées ou perdues en puissance sur 7 jours. KvK : victoires – défaites sur toutes les saisons connues.")}</p>
      </div>
    </div>
  );
}

function Bar({ v, max }: { v: number | null; max: number }) {
  if (v == null || v <= 0) return null;
  return (
    <span className="ml-auto mt-1 block h-1 w-24 rounded-full bg-line/70" aria-hidden>
      <span className="ml-auto block h-1 rounded-full bg-series-a" style={{ width: `${Math.min(100, (v / max) * 100)}%` }} />
    </span>
  );
}
