import Link from "next/link";
import { Glyph } from "@/components/glyphs";
import { formatPercent, formatPower } from "@/lib/format";
import type { KingdomRecord, PastMatch, SeasonSummary } from "@/lib/kvk/history";
import { getT } from "@/i18n/server";

const K = ({ id, strong }: { id: number; strong?: boolean }) => (
  <Link href={`/kingdoms/${id}`} className={`num font-bold hover:underline ${strong ? "text-gold-hi" : "text-ink"}`}>#{id}</Link>
);

/** Bilan d'une saison terminée : conquêtes/défenses et faits marquants. */
export async function SeasonRecap({ season, matches, highlights }: {
  season: number;
  matches: PastMatch[];
  highlights: { crushing: PastMatch | null; closest: PastMatch | null; biggest: PastMatch | null; share: (m: PastMatch) => number };
}) {
  const { t, tag } = await getT();
  const decided = matches.filter((m) => m.winner != null && m.prepWinner != null);
  const conq = decided.filter((m) => m.winner === m.prepWinner).length;
  const def = decided.length - conq;
  const pct = decided.length ? conq / decided.length : 0;
  const top = (m: PastMatch) => (m.scoreA! >= m.scoreB! ? m.a : m.b);
  const low = (m: PastMatch) => (m.scoreA! >= m.scoreB! ? m.b : m.a);
  const facts = [
    highlights.crushing && {
      icon: Glyph.trend,
      label: t("Préparation la plus écrasante"),
      body: <><K id={top(highlights.crushing)} strong /> {t("écrase")} <K id={low(highlights.crushing)} /></>,
      value: t("{p} des points", { p: formatPercent(highlights.share(highlights.crushing), 0, tag) }),
    },
    highlights.closest && {
      icon: Glyph.hourglass,
      label: t("Préparation la plus serrée"),
      body: <><K id={highlights.closest.a} /> {t("contre")} <K id={highlights.closest.b} /></>,
      value: t("écart de {v}", { v: formatPower(Math.abs(highlights.closest.scoreA! - highlights.closest.scoreB!)) }),
    },
    highlights.biggest && {
      icon: Glyph.crown,
      label: t("Plus gros total de préparation"),
      body: <><K id={highlights.biggest.a} /> {t("contre")} <K id={highlights.biggest.b} /></>,
      value: t("{v} cumulés", { v: formatPower(highlights.biggest.scoreA! + highlights.biggest.scoreB!) }),
    },
  ].filter(Boolean) as { icon: (c?: string) => React.ReactNode; label: string; body: React.ReactNode; value: string }[];

  return (
    <section aria-labelledby="recap-title" className="panel px-5 py-6 sm:px-8">
      <h2 id="recap-title" className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-xl font-bold tracking-[0.06em]">
        <span className="text-gold">{Glyph.swords("h-5 w-5")}</span>{t("Bilan de la saison {n}", { n: season })}
      </h2>
      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <div className="flex items-end justify-between text-sm">
            <span><span className="num text-3xl font-black text-ink">{conq.toLocaleString(tag)}</span> <span className="text-dim">{t("conquêtes")}</span></span>
            <span className="text-right"><span className="num text-3xl font-black text-ink">{def.toLocaleString(tag)}</span> <span className="text-dim">{t("défenses")}</span></span>
          </div>
          <div className="mt-3 flex h-3 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={t("{p} de conquêtes", { p: formatPercent(pct, 0, tag) })}>
            <div className="rounded-l-full bg-series-b" style={{ width: `${pct * 100}%` }} />
            <div className="flex-1 rounded-r-full bg-series-a" />
          </div>
          <p className="mt-2 text-xs text-dim">
            {t("Le royaume qui gagne la préparation attaque : il a conquis son adversaire dans {p} des {n} batailles.", { p: formatPercent(pct, 0, tag), n: decided.length.toLocaleString(tag) })}
          </p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-3">
          {facts.map((f) => (
            <li key={f.label} className="tile px-4 py-3">
              <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-dim"><span className="text-gold">{f.icon("h-3.5 w-3.5")}</span>{f.label}</span>
              <p className="mt-2 text-sm">{f.body}</p>
              <p className="num mt-0.5 text-xs text-gold">{f.value}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Taux de conquête par saison : barres d'une seule teinte, survol pour la valeur exacte. */
export async function ConquestChart({ seasons }: { seasons: SeasonSummary[] }) {
  const data = seasons.filter((s) => s.conquestRate != null && s.matches >= 20);
  if (data.length < 2) return null;
  const { t, tag } = await getT();
  const W = 720;
  const H = 180;
  const pad = { l: 34, r: 8, t: 12, b: 24 };
  const bw = (W - pad.l - pad.r) / data.length;
  const y = (v: number) => pad.t + (1 - v) * (H - pad.t - pad.b);
  const last = data[data.length - 1];
  const avg = data.reduce((s, d) => s + d.conquestRate!, 0) / data.length;
  return (
    <section aria-labelledby="conq-title" className="panel px-5 py-6 sm:px-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="conq-title" className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-xl font-bold tracking-[0.06em]">
          <span className="text-gold">{Glyph.trend("h-5 w-5")}</span>{t("Taux de conquête par saison")}
        </h2>
        <span className="text-xs text-dim">{t("part des batailles gagnées par l'attaquant · moyenne {p}", { p: formatPercent(avg, 0, tag) })}</span>
      </div>
      <div className="mt-4 overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[520px]" role="img" aria-label={t("Taux de conquête de la saison {a} à {b}", { a: data[0].season, b: last.season })}>
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#233050" strokeWidth={v === 0.5 ? 1 : 0.6} strokeDasharray={v === 0 || v === 1 ? undefined : "3 4"} />
              <text x={pad.l - 6} y={y(v) + 3.5} textAnchor="end" className="fill-[#8f9cba] text-[10px]">{v * 100} %</text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = pad.l + i * bw + 2;
            const top = y(d.conquestRate!);
            const isLast = d === last;
            return (
              <g key={d.season} className="group">
                <title>{t("Saison {n} : {p} de conquêtes sur {m} affiches", { n: d.season, p: formatPercent(d.conquestRate!, 0, tag), m: d.matches })}</title>
                <rect x={pad.l + i * bw} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent" />
                <path
                  d={`M${x},${y(0)} V${top + 4} a4,4 0 0 1 4,-4 H${x + bw - 8} a4,4 0 0 1 4,4 V${y(0)} Z`}
                  className="fill-[#338ced] opacity-80 transition-opacity group-hover:opacity-100"
                />
                {(isLast || i % 2 === 0) && (
                  <text x={x + (bw - 4) / 2} y={H - 8} textAnchor="middle" className="fill-[#8f9cba] text-[10px]">S{d.season}</text>
                )}
                {isLast && (
                  <text x={x + (bw - 4) / 2} y={top - 5} textAnchor="middle" className="fill-[#edf1fa] text-[11px] font-semibold">{formatPercent(d.conquestRate!, 0, tag)}</text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}

/** Palmarès : meilleurs bilans, séries en cours, Elo. */
export async function HallOfFame({ records, elo }: { records: KingdomRecord[]; elo: { id: number; elo: number; rank: number }[] }) {
  const { t, tag } = await getT();
  const best = records.filter((r) => r.games >= 10).sort((a, b) => b.wins / b.games - a.wins / a.games || b.wins - a.wins).slice(0, 10);
  const streaks = records.filter((r) => r.streak > 0).sort((a, b) => b.streak - a.streak || b.wins - a.wins).slice(0, 10);
  const cols: { title: string; icon: (c?: string) => React.ReactNode; rows: { id: number; main: string; sub: string }[] }[] = [
    { title: t("Meilleurs bilans"), icon: Glyph.crown, rows: best.map((r) => ({ id: r.id, main: formatPercent(r.wins / r.games, 0, tag), sub: t("{w} V – {l} D", { w: r.wins, l: r.games - r.wins }) })) },
    { title: t("Séries en cours"), icon: Glyph.trend, rows: streaks.map((r) => ({ id: r.id, main: `🔥 ${r.streak}`, sub: t("{w} V – {l} D", { w: r.wins, l: r.games - r.wins }) })) },
    { title: t("Elo KvK"), icon: Glyph.swords, rows: elo.slice(0, 10).map((r) => ({ id: r.id, main: r.elo.toLocaleString(tag), sub: t("{rank}e en puissance", { rank: r.rank }) })) },
  ];
  return (
    <section aria-labelledby="hof-title">
      <h2 id="hof-title" className="mb-4 flex items-center gap-2.5 font-[family-name:var(--font-display)] text-xl font-bold tracking-[0.06em]">
        <span className="text-gold">{Glyph.crown("h-5 w-5")}</span>{t("Panthéon du KvK")}
      </h2>
      <div className="grid gap-4 md:grid-cols-3">
        {cols.map((c) => (
          <div key={c.title} className="panel px-5 py-5">
            <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">{c.icon("h-4 w-4")}{c.title}</h3>
            <ol className="mt-3 space-y-1.5">
              {c.rows.map((r, i) => (
                <li key={r.id}>
                  <Link href={`/kingdoms/${r.id}`} className="group grid grid-cols-[1.5rem_1fr_auto] items-center gap-2 rounded-lg px-2 py-1.5 transition hover:bg-elev-2">
                    <span className={`num text-xs ${i < 3 ? "font-bold text-gold" : "text-dim"}`}>{i + 1}</span>
                    <span>
                      <span className="num font-semibold text-ink group-hover:text-gold">#{r.id}</span>
                      <span className="num ml-2 text-[11px] text-dim">{r.sub}</span>
                    </span>
                    <span className="num text-sm font-bold text-ink">{r.main}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-dim">{t("Bilans : au moins 10 KvK joués. Séries : victoires consécutives jusqu'à la dernière saison.")}</p>
    </section>
  );
}
