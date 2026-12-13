"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/icons";
import { Glyph } from "@/components/glyphs";
import { setMyKingdom, useMyKingdom } from "@/components/my-kingdom";
import { useLocale, useT } from "@/i18n/client";
import { msg } from "@/i18n/translate";
import { formatPercent, formatPower } from "@/lib/format";
import type { KingdomRecord, Verdict } from "@/lib/kvk/history";
import type { KingdomBoardRow } from "@/lib/queries";

interface WarRoom {
  ok: boolean;
  kid: number;
  me: KingdomBoardRow | null;
  opponent: KingdomBoardRow | null;
  record: KingdomRecord | null;
  opponentRecord: KingdomRecord | null;
  current: {
    season: number;
    opponent: number | null;
    prob: number | null;
    frozen: boolean;
    myScore: number | null;
    oppScore: number | null;
    prepWinner: number | null;
    winner: number | null;
    verdict: Verdict | null;
  } | null;
  history: { season: number; opponent: number; verdict: Verdict | null; won: boolean | null; myScore: number | null; oppScore: number | null }[];
  forces: { me: Forces; opponent: Forces | null };
  headToHead: { season: number; won: boolean | null; verdict: Verdict | null }[];
}

interface Forces {
  curve: number[];
  top: { id: string; nickname: string; avatarUrl: string | null; power: number; tag: string | null }[];
  alliances: { id: string; tag: string; name: string; power: number; members: number }[];
}

export const VERDICT: Record<Verdict, { label: string; short: string; win: boolean }> = {
  conquest: { label: msg("Conquête !"), short: msg("Conquête"), win: true },
  defended: { label: msg("Défense réussie !"), short: msg("Défense"), win: true },
  repelled: { label: msg("Assaut repoussé"), short: msg("Repoussé"), win: false },
  conquered: { label: msg("Royaume conquis"), short: msg("Conquis"), win: false },
};

function Streak({ n }: { n: number }) {
  const t = useT();
  if (!n) return null;
  return (
    <span className={`num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${n > 0 ? "border-good/40 bg-good/10 text-good" : "border-critical/40 bg-critical/10 text-critical"}`}>
      {n > 1 ? t("🔥 {n} victoires d'affilée", { n }) : n === 1 ? t("🔥 1 victoire d'affilée") : n < -1 ? t("{n} défaites d'affilée", { n: -n }) : t("1 défaite d'affilée")}
    </span>
  );
}

function Side({ row, rec, kid, right, won, prob, label }: { row: KingdomBoardRow | null; rec: KingdomRecord | null; kid: number; right?: boolean; won: boolean; prob: number | null; label: string }) {
  const t = useT();
  return (
    <div className={`relative min-w-0 ${right ? "text-right" : ""}`}>
      <p className={`text-[11px] font-semibold uppercase tracking-[0.2em] ${right ? "text-series-b" : "text-series-a"}`}>{label}</p>
      <Link href={`/kingdoms/${kid}`} className={`mt-1 flex items-center gap-2 ${right ? "justify-end" : ""}`}>
        {won && !right && <span className="text-gold drop-shadow-[0_0_10px_var(--gold)]">{Glyph.crown("h-5 w-5 sm:h-9 sm:w-9")}</span>}
        <span className={`font-[family-name:var(--font-display)] text-[2.1rem] font-black leading-none sm:text-7xl ${won ? "gold-text" : "text-ink"}`}>#{kid}</span>
        {won && right && <span className="text-gold drop-shadow-[0_0_10px_var(--gold)]">{Glyph.crown("h-5 w-5 sm:h-9 sm:w-9")}</span>}
      </Link>
      {row && <p className="num mt-2 text-sm text-dim">{t("{rank}e mondial", { rank: row.rank })} · {formatPower(row.power)}</p>}
      {rec && (
        <div className={`mt-2 flex flex-wrap items-center gap-2 ${right ? "justify-end" : ""}`}>
          <span className="num text-sm font-semibold text-ink">{t("{w} V – {l} D", { w: rec.wins, l: rec.games - rec.wins })}</span>
          <Streak n={rec.streak} />
        </div>
      )}
      {prob != null && <p className="num mt-3 text-4xl font-black text-ink sm:text-5xl">{Math.round(prob * 100)} %</p>}
    </div>
  );
}

/** Ligne du face-à-face : barres en miroir, la meilleure valeur en gras. */
function Tape({ label, a, b, fmt }: { label: string; a: number | null; b: number | null; fmt: (v: number) => string }) {
  const max = Math.max(Math.abs(a ?? 0), Math.abs(b ?? 0), 1);
  const lead = a != null && b != null && a !== b ? (a > b ? "a" : "b") : null;
  return (
    <li className="grid grid-cols-[1fr_5.5rem_1fr] items-center gap-2 sm:grid-cols-[1fr_9rem_1fr] sm:gap-3">
      <span className="flex items-center justify-end gap-2">
        <span className={`num whitespace-nowrap text-sm ${lead === "a" ? "font-bold text-ink" : "text-dim"}`}>{a != null ? fmt(a) : "—"}</span>
        <span className="h-2.5 w-full max-w-[14rem] rounded-l-full bg-line/50" aria-hidden>
          <span className="ml-auto block h-2.5 rounded-l-full bg-series-a" style={{ width: `${a != null && a > 0 ? (a / max) * 100 : 0}%` }} />
        </span>
      </span>
      <span className="text-center text-[10px] font-semibold uppercase leading-tight tracking-[0.08em] text-dim sm:text-[11px] sm:tracking-[0.12em]">{label}</span>
      <span className="flex items-center gap-2">
        <span className="h-2.5 w-full max-w-[14rem] rounded-r-full bg-line/50" aria-hidden>
          <span className="block h-2.5 rounded-r-full bg-series-b" style={{ width: `${b != null && b > 0 ? (b / max) * 100 : 0}%` }} />
        </span>
        <span className={`num whitespace-nowrap text-sm ${lead === "b" ? "font-bold text-ink" : "text-dim"}`}>{b != null ? fmt(b) : "—"}</span>
      </span>
    </li>
  );
}

function Picker() {
  const t = useT();
  const [v, setV] = useState("");
  return (
    <section className="panel relative overflow-hidden px-6 py-10 text-center sm:py-14">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_200px_at_25%_50%,#338ced22,transparent),radial-gradient(600px_200px_at_75%_50%,#e7662422,transparent)]" />
      <div className="relative">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-gold/40 bg-gold/10 text-gold">{Glyph.swords("h-8 w-8")}</span>
        <h2 className="mt-4 font-[family-name:var(--font-display)] text-2xl font-bold sm:text-3xl">{t("Ta salle de guerre")}</h2>
        <p className="mx-auto mt-2 max-w-md text-dim">{t("Entre ton numéro de royaume : face-à-face avec ton adversaire, forces comparées et tout ton historique KvK.")}</p>
        <form
          className="mx-auto mt-6 flex max-w-sm gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(v.replace(/\D/g, ""));
            if (n > 0) setMyKingdom(n);
          }}
        >
          <label className="relative flex-1">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-bold text-gold">#</span>
            <input value={v} onChange={(e) => setV(e.target.value)} inputMode="numeric" placeholder="265" aria-label={t("N° de royaume")} className="num h-12 w-full rounded-xl border border-line bg-bg/70 pl-9 pr-3 text-lg focus:border-gold focus:outline-none" />
          </label>
          <button className="btn-gold h-12 rounded-xl px-5">{t("Entrer")}</button>
        </form>
      </div>
    </section>
  );
}

/** Salle de guerre de « mon royaume » : grand face-à-face, comparatif et historique. */
export function WarRoomPanel({ focus = null }: { focus?: number | null }) {
  const mine = useMyKingdom();
  const router = useRouter();
  const t = useT();
  const { tag } = useLocale();
  const kid = focus ?? mine;
  const scouting = focus != null && focus !== mine;
  const [tab, setTab] = useState<"tape" | "intel" | "history">("tape");
  const [copied, setCopied] = useState(false);
  const [scout, setScout] = useState("");
  const [data, setData] = useState<WarRoom | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!kid) return;
    let alive = true;
    fetch(`/api/ui/kvk/kingdom/${kid}`)
      .then((r) => r.json() as Promise<WarRoom>)
      .then((d) => {
        if (!alive) return;
        if (d.ok) {
          setData(d);
          setFailed(false);
        } else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [kid]);

  if (!kid) return <Picker />;
  if (failed) {
    return (
      <section className="panel px-6 py-8 text-center">
        <p className="text-dim">{t("Pas de données KvK pour le royaume #{id}.", { id: kid })}</p>
        <button onClick={() => setMyKingdom(null)} className="mt-3 text-sm text-gold hover:underline">{t("Choisir un autre royaume")}</button>
      </section>
    );
  }
  if (!data || data.kid !== kid) return <section className="panel h-[28rem] animate-pulse" aria-busy />;

  const c = data.current;
  const me = data.me;
  const opp = data.opponent;
  const verdict = c?.verdict ? VERDICT[c.verdict] : null;
  const rec = data.record;
  const total = (x: KingdomRecord | null) => (x && x.games ? x.wins / x.games : null);

  return (
    <section className="panel relative overflow-hidden">
      {/* Deux camps : halo bleu à gauche, orange à droite */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 top-0 h-96 w-96 rounded-full bg-series-a/20 blur-3xl" />
        <div className="absolute -right-32 top-0 h-96 w-96 rounded-full bg-series-b/20 blur-3xl" />
        <div className="absolute left-1/2 top-0 h-32 w-px bg-gradient-to-b from-gold/50 to-transparent" />
      </div>

      <div className="relative px-5 pb-6 pt-6 sm:px-10 sm:pt-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-semibold uppercase tracking-[0.2em] text-gold">
            {scouting ? t("Analyse de #{id}", { id: data.kid }) : t("Ton affiche")}{c && ` · ${t("saison {n}", { n: c.season })}`}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const n = Number(scout.replace(/\D/g, ""));
                if (n > 0) router.push(`/kvk?k=${n}#salle`, { scroll: false });
                setScout("");
              }}
              className="flex"
            >
              <input value={scout} onChange={(e) => setScout(e.target.value)} inputMode="numeric" placeholder={t("Analyser #…")} aria-label={t("Analyser un autre royaume")} className="num h-8 w-28 rounded-l-lg border border-line bg-bg/70 px-2.5 placeholder:text-dim focus:border-gold focus:outline-none" />
              <button className="h-8 rounded-r-lg border border-l-0 border-line px-2.5 text-dim hover:border-gold hover:text-gold" aria-label={t("Analyser")}>{Glyph.search("h-3.5 w-3.5")}</button>
            </form>
            <button
              onClick={async () => {
                const url = `${location.origin}/kvk?k=${data.kid}#salle`;
                try {
                  if (navigator.share) await navigator.share({ title: t("KvK · royaume #{id}", { id: data.kid }), url });
                  else await navigator.clipboard.writeText(url);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                } catch {
                  /* partage annulé */
                }
              }}
              className="h-8 rounded-lg border border-gold/50 px-3 font-semibold text-gold hover:bg-gold/10"
            >
              {copied ? t("✓ Lien copié") : t("Partager")}
            </button>
            {scouting ? (
              <>
                <button onClick={() => setMyKingdom(data.kid)} className="h-8 rounded-lg border border-line px-3 text-dim hover:text-ink">{t("★ C'est mon royaume")}</button>
                {mine && <Link href="/kvk#salle" className="h-8 rounded-lg border border-line px-3 leading-8 text-dim hover:text-ink">{t("Revenir à #{id}", { id: mine })}</Link>}
              </>
            ) : (
              <button onClick={() => setMyKingdom(null)} className="h-8 px-1 text-dim hover:text-ink">{t("Changer")}</button>
            )}
          </div>
        </div>

        {c && c.opponent ? (
          <>
            <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-1.5 sm:gap-6">
              <Side row={me} rec={rec} kid={data.kid} won={c.winner === data.kid} prob={c.winner == null ? c.prob : null} label={scouting ? t("Royaume analysé") : t("★ Mon royaume")} />
              <div className="flex flex-col items-center pt-6 sm:pt-8">
                <span className="grid h-11 w-11 place-items-center rounded-full border-2 border-gold/60 bg-bg text-gold shadow-[0_0_30px_-6px_var(--gold)] sm:h-20 sm:w-20">
                  {Glyph.swords("h-5 w-5 sm:h-10 sm:w-10")}
                </span>
                <span className="mt-2 font-[family-name:var(--font-display)] text-lg font-black tracking-widest text-dim">VS</span>
              </div>
              <Side row={opp} rec={data.opponentRecord} kid={c.opponent} right won={c.winner === c.opponent} prob={c.winner == null && c.prob != null ? 1 - c.prob : null} label={t("Adversaire")} />
            </div>

            {verdict && (
              <p className={`mt-6 text-center font-[family-name:var(--font-display)] text-2xl font-bold sm:text-3xl ${verdict.win ? "gold-text" : "text-dim"}`}>
                {t(verdict.label)}
              </p>
            )}
            {c.winner == null && c.prob != null && (
              <div className="mx-auto mt-6 max-w-2xl">
                <div className="flex h-3 gap-[2px] overflow-hidden rounded-full">
                  <div className="rounded-l-full bg-series-a" style={{ width: `${c.prob * 100}%` }} />
                  <div className="flex-1 rounded-r-full bg-series-b" />
                </div>
                <p className="mt-1.5 text-center text-xs text-dim">{c.frozen ? t("chances de victoire (pronostic figé à l'annonce)") : t("chances de victoire (pronostic en direct)")}</p>
              </div>
            )}

            {c.myScore != null && c.oppScore != null && (
              <div className="mx-auto mt-6 max-w-2xl rounded-2xl border border-line bg-bg/40 px-4 py-3">
                <p className="text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-dim">{t("Points de préparation")}</p>
                <div className="mt-2 grid grid-cols-[auto_1fr_auto] items-center gap-3">
                  <span className={`num flex items-center gap-1 text-lg ${c.prepWinner === data.kid ? "font-bold text-ink" : "text-dim"}`}>
                    {c.prepWinner === data.kid && <span className="text-gold">{Glyph.crown("h-4 w-4")}</span>}{formatPower(c.myScore)}
                  </span>
                  <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={t("répartition des points de préparation")}>
                    <div className="bg-series-a" style={{ width: `${(c.myScore / Math.max(1, c.myScore + c.oppScore)) * 100}%` }} />
                    <div className="flex-1 bg-series-b" />
                  </div>
                  <span className={`num flex items-center gap-1 text-lg ${c.prepWinner === c.opponent ? "font-bold text-ink" : "text-dim"}`}>
                    {formatPower(c.oppScore)}{c.prepWinner === c.opponent && <span className="text-gold">{Glyph.crown("h-4 w-4")}</span>}
                  </span>
                </div>
                <p className="mt-1.5 text-center text-[11px] text-dim">
                  {c.prepWinner === data.kid ? t("Préparation gagnée : #{id} attaque.", { id: data.kid }) : c.prepWinner ? t("Préparation perdue : #{id} défend.", { id: data.kid }) : t("Préparation en cours.")}
                </p>
              </div>
            )}
          </>
        ) : (
          <p className="py-6 text-center text-dim">{t("Pas encore d'affiche pour #{id} cette saison.", { id: data.kid })}</p>
        )}
      </div>

      <div role="tablist" aria-label={t("Analyse")} className="relative flex gap-1 overflow-x-auto border-t border-line/70 bg-bg/40 px-5 pt-3 sm:px-10">
        {(
          [
            ["tape", t("Face-à-face")],
            ["intel", t("Renseignement")],
            ["history", t("Historique ({n})", { n: data.history.length })],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`relative shrink-0 rounded-t-lg px-4 py-2.5 text-sm font-semibold transition ${tab === k ? "bg-elev text-gold" : "text-dim hover:text-ink"}`}
          >
            {label}
            {tab === k && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-gold" />}
          </button>
        ))}
      </div>
      {tab === "tape" && me && opp && (
        <div className="relative border-t border-line/70 bg-bg/30 px-5 py-6 sm:px-10">
                    <ul className="space-y-3">
            <Tape label={t("Puissance")} a={me.power} b={opp.power} fmt={formatPower} />
            <Tape label={t("Top 100")} a={me.top100} b={opp.top100} fmt={formatPower} />
            <Tape label={t("7 jours")} a={me.gain} b={opp.gain} fmt={(v) => `${v >= 0 ? "+" : ""}${formatPower(v)}`} />
            <Tape label={t("Kills")} a={me.kills} b={opp.kills} fmt={formatPower} />
            <Tape label={t("Actifs")} a={me.active} b={opp.active} fmt={(v) => v.toLocaleString(tag)} />
            <Tape label={t("Elo KvK")} a={me.elo} b={opp.elo} fmt={(v) => v.toLocaleString(tag)} />
            <Tape label={t("Victoires KvK")} a={total(rec)} b={total(data.opponentRecord)} fmt={(v) => formatPercent(v, 0, tag)} />
          </ul>
        </div>
      )}

      {tab === "intel" && <Intel data={data} />}
      {tab === "history" && data.history.length > 0 && (
        <div className="relative border-t border-line/70 px-5 py-6 sm:px-10">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">{t("Historique KvK de #{id}", { id: data.kid })}</h3>
            {rec && (
              <span className="text-xs text-dim">
                {t("{c} conquêtes · {d} défenses · meilleure série {b}", { c: rec.conquests, d: rec.defenses, b: rec.best })}
              </span>
            )}
          </div>
          <ol className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
            {data.history.map((h) => {
              const v = h.verdict ? VERDICT[h.verdict] : null;
              return (
                <li key={h.season} className="shrink-0">
                  <Link
                    href={`/kingdoms/${h.opponent}`}
                    className={`tile flex w-28 flex-col items-center px-2 py-3 text-center ${v?.win ? "border-good/40" : v ? "border-critical/30" : ""}`}
                    title={h.myScore != null && h.oppScore != null ? t("Préparation {a} – {b}", { a: formatPower(h.myScore), b: formatPower(h.oppScore) }) : undefined}
                  >
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-dim">{t("Saison {n}", { n: h.season })}</span>
                    <span className={`mt-1 grid h-8 w-8 place-items-center rounded-full text-sm font-black ${v?.win ? "bg-good/15 text-good" : v ? "bg-critical/15 text-critical" : "bg-line text-dim"}`}>
                      {v ? (v.win ? t("V") : t("D")) : "…"}
                    </span>
                    <span className="num mt-1 text-sm font-semibold text-ink">{t("vs #{id}", { id: h.opponent })}</span>
                    <span className="text-[11px] text-dim">{v ? t(v.short) : t("en cours")}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}

/** Puissance des 100 premiers gouverneurs de chaque camp, rang par rang (survol : valeurs au rang pointé). */
function DepthChart({ a, b, aId, bId }: { a: number[]; b: number[]; aId: number; bId: number | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const t = useT();
  const W = 720;
  const H = 220;
  const pad = { l: 48, r: 44, t: 12, b: 24 };
  const n = Math.max(a.length, b.length, 2);
  const max = Math.max(1, ...a, ...b);
  const x = (i: number) => pad.l + (i / (n - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const path = (vs: number[]) => vs.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => k * max);
  const h = hover != null ? hover : null;
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={bId ? t("Puissance des 100 premiers gouverneurs de #{a} et #{b}, du 1er au 100e", { a: aId, b: bId }) : t("Puissance des 100 premiers gouverneurs de #{a}, du 1er au 100e", { a: aId })}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          setHover(Math.max(0, Math.min(n - 1, Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (n - 1)))));
        }}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#233050" strokeWidth={0.6} strokeDasharray={v ? "3 4" : undefined} />
            <text x={pad.l - 6} y={y(v) + 3.5} textAnchor="end" className="fill-[#8f9cba] text-[10px]">{formatPower(v)}</text>
          </g>
        ))}
        {[1, 25, 50, 75, 100].filter((r) => r <= n).map((r) => (
          <text key={r} x={x(r - 1)} y={H - 6} textAnchor="middle" className="fill-[#8f9cba] text-[10px]">{t("{n}e", { n: r })}</text>
        ))}
        {b.length > 1 && <path d={path(b)} fill="none" stroke="var(--series-b)" strokeWidth={2} strokeLinejoin="round" />}
        <path d={path(a)} fill="none" stroke="var(--series-a)" strokeWidth={2} strokeLinejoin="round" />
        {a.length > 0 && <text x={x(a.length - 1) + 6} y={y(a[a.length - 1]) + 4} className="fill-[#edf1fa] text-[11px] font-semibold">#{aId}</text>}
        {bId && b.length > 0 && <text x={x(b.length - 1) + 6} y={y(b[b.length - 1]) + 14} className="fill-[#edf1fa] text-[11px] font-semibold">#{bId}</text>}
        {h != null && (
          <g>
            <line x1={x(h)} x2={x(h)} y1={pad.t} y2={H - pad.b} stroke="#8f9cba" strokeWidth={1} />
            {a[h] != null && <circle cx={x(h)} cy={y(a[h])} r={4.5} fill="var(--series-a)" stroke="#0f1628" strokeWidth={2} />}
            {b[h] != null && <circle cx={x(h)} cy={y(b[h])} r={4.5} fill="var(--series-b)" stroke="#0f1628" strokeWidth={2} />}
          </g>
        )}
      </svg>
      {h != null && (
        <div className="pointer-events-none absolute top-2 rounded-lg border border-line bg-bg/95 px-3 py-2 text-xs shadow-xl" style={{ left: `clamp(0px, calc(${(x(h) / W) * 100}% + 12px), calc(100% - 10rem))` }}>
          <p className="font-semibold text-ink">{t("{n}e gouverneur", { n: h + 1 })}</p>
          <p className="num flex items-center gap-1.5 text-dim"><span className="h-2 w-2 rounded-full bg-series-a" />#{aId} : <span className="text-ink">{a[h] != null ? formatPower(a[h]) : "—"}</span></p>
          {bId && <p className="num flex items-center gap-1.5 text-dim"><span className="h-2 w-2 rounded-full bg-series-b" />#{bId} : <span className="text-ink">{b[h] != null ? formatPower(b[h]) : "—"}</span></p>}
        </div>
      )}
    </div>
  );
}

function Roster({ title, f, kid, color }: { title: string; f: Forces; kid: number; color: string }) {
  const t = useT();
  return (
    <div className="min-w-0">
      <h4 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-dim">
        <span className={`h-2 w-2 rounded-full ${color}`} />{title} <Link href={`/kingdoms/${kid}`} className="text-gold hover:underline">#{kid}</Link>
      </h4>
      <ol className="mt-2 space-y-1">
        {f.top.map((p, i) => (
          <li key={p.id}>
            <Link href={`/players/${p.id}`} className="group grid grid-cols-[1.25rem_auto_1fr_auto] items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-elev-2">
              <span className="num text-[11px] text-dim">{i + 1}</span>
              <Avatar src={p.avatarUrl} name={p.nickname} size="xs" />
              <span className="min-w-0 truncate text-sm text-ink group-hover:text-gold">{p.tag && <span className="text-dim">[{p.tag}] </span>}{p.nickname}</span>
              <span className="num text-sm font-semibold text-ink">{formatPower(p.power)}</span>
            </Link>
          </li>
        ))}
      </ol>
      {f.alliances.length > 0 && (
        <>
          <h5 className="mt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-dim">{t("Alliances principales")}</h5>
          <ul className="mt-1.5 space-y-1">
            {f.alliances.map((a) => (
              <li key={a.id}>
                <Link href={`/alliances/${a.id}`} className="group flex items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-sm hover:bg-elev-2">
                  <span className="min-w-0 truncate"><span className="font-semibold text-ink group-hover:text-gold">[{a.tag}]</span> <span className="text-dim">{a.name}</span></span>
                  <span className="num shrink-0 text-dim"><span className="font-semibold text-ink">{formatPower(a.power)}</span> · {t("{n} m.", { n: a.members })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Onglet renseignement : profondeur des forces, paliers, top 10, alliances, rencontres passées. */
function Intel({ data }: { data: WarRoom }) {
  const me = data.forces.me;
  const opp = data.forces.opponent;
  const oppId = data.current?.opponent ?? null;
  const sum = (v: number[], k: number) => v.slice(0, k).reduce((s, x) => s + x, 0);
  const over = (v: number[], min: number) => v.filter((x) => x >= min).length;
  const t = useT();
  const { tag } = useLocale();
  const count = (v: number) => v.toLocaleString(tag);
  return (
    <div className="relative space-y-8 px-5 py-6 sm:px-10">
      <div>
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">{t("Profondeur des forces · top 100")}</h3>
        <p className="mt-1 text-xs text-dim">{t("Puissance de chaque gouverneur, du 1er au 100e. Survole la courbe pour comparer un rang précis.")}</p>
        <div className="-mx-5 mt-3 overflow-x-auto px-5 sm:mx-0 sm:px-0"><div className="min-w-[560px]"><DepthChart a={me.curve} b={opp?.curve ?? []} aId={data.kid} bId={opp ? oppId : null} /></div></div>
      </div>

      {opp && (
        <ul className="space-y-3">
          <Tape label={t("Top 10 cumulé")} a={sum(me.curve, 10)} b={sum(opp.curve, 10)} fmt={formatPower} />
          <Tape label={t("Top 50 cumulé")} a={sum(me.curve, 50)} b={sum(opp.curve, 50)} fmt={formatPower} />
          <Tape label={t("Joueurs ≥ 1B")} a={over(me.curve, 1e9)} b={over(opp.curve, 1e9)} fmt={count} />
          <Tape label={t("Joueurs ≥ 500M")} a={over(me.curve, 5e8)} b={over(opp.curve, 5e8)} fmt={count} />
          <Tape label={t("Joueurs ≥ 300M")} a={over(me.curve, 3e8)} b={over(opp.curve, 3e8)} fmt={count} />
        </ul>
      )}

      <div className={`grid gap-8 ${opp ? "md:grid-cols-2" : ""}`}>
        <Roster title={t("Top 10")} f={me} kid={data.kid} color="bg-series-a" />
        {opp && oppId && <Roster title={t("Top 10")} f={opp} kid={oppId} color="bg-series-b" />}
      </div>

      {oppId && (
        <div className="rounded-xl border border-line bg-bg/40 px-4 py-3 text-sm">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-dim">{t("Rencontres passées avec #{id} :", { id: oppId })} </span>
          {data.headToHead.filter((h) => h.season !== data.current?.season).length === 0 ? (
            <span className="text-dim">{t("première rencontre.")}</span>
          ) : (
            data.headToHead
              .filter((h) => h.season !== data.current?.season)
              .map((h) => (
                <span key={h.season} className={`num ml-2 inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${h.won ? "border-good/40 text-good" : "border-critical/40 text-critical"}`}>
                  S{h.season} · {h.verdict ? t(VERDICT[h.verdict].short) : h.won ? t("V") : t("D")}
                </span>
              ))
          )}
        </div>
      )}
    </div>
  );
}
