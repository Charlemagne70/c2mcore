"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Glyph } from "@/components/glyphs";
import { setMyKingdom, useMyKingdom } from "@/components/my-kingdom";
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
}

export const VERDICT: Record<Verdict, { label: string; short: string; win: boolean }> = {
  conquest: { label: "Conquête !", short: "Conquête", win: true },
  defended: { label: "Défense réussie !", short: "Défense", win: true },
  repelled: { label: "Assaut repoussé", short: "Repoussé", win: false },
  conquered: { label: "Royaume conquis", short: "Conquis", win: false },
};

function Streak({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className={`num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${n > 0 ? "border-good/40 bg-good/10 text-good" : "border-critical/40 bg-critical/10 text-critical"}`}>
      {n > 0 ? `🔥 ${n} victoire${n > 1 ? "s" : ""} d'affilée` : `${-n} défaite${n < -1 ? "s" : ""} d'affilée`}
    </span>
  );
}

function Side({ row, rec, kid, right, won, prob }: { row: KingdomBoardRow | null; rec: KingdomRecord | null; kid: number; right?: boolean; won: boolean; prob: number | null }) {
  return (
    <div className={`relative min-w-0 ${right ? "text-right" : ""}`}>
      <p className={`text-[11px] font-semibold uppercase tracking-[0.2em] ${right ? "text-series-b" : "text-series-a"}`}>{right ? "Adversaire" : "★ Mon royaume"}</p>
      <Link href={`/kingdoms/${kid}`} className={`mt-1 flex items-center gap-2 ${right ? "justify-end" : ""}`}>
        {won && !right && <span className="text-gold drop-shadow-[0_0_10px_var(--gold)]">{Glyph.crown("h-5 w-5 sm:h-9 sm:w-9")}</span>}
        <span className={`font-[family-name:var(--font-display)] text-[2.1rem] font-black leading-none sm:text-7xl ${won ? "gold-text" : "text-ink"}`}>#{kid}</span>
        {won && right && <span className="text-gold drop-shadow-[0_0_10px_var(--gold)]">{Glyph.crown("h-5 w-5 sm:h-9 sm:w-9")}</span>}
      </Link>
      {row && <p className="num mt-2 text-sm text-dim">{row.rank}e mondial · {formatPower(row.power)}</p>}
      {rec && (
        <div className={`mt-2 flex flex-wrap items-center gap-2 ${right ? "justify-end" : ""}`}>
          <span className="num text-sm font-semibold text-ink">{rec.wins} V – {rec.games - rec.wins} D</span>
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
  const [v, setV] = useState("");
  return (
    <section className="panel relative overflow-hidden px-6 py-10 text-center sm:py-14">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_200px_at_25%_50%,#338ced22,transparent),radial-gradient(600px_200px_at_75%_50%,#e7662422,transparent)]" />
      <div className="relative">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-gold/40 bg-gold/10 text-gold">{Glyph.swords("h-8 w-8")}</span>
        <h2 className="mt-4 font-[family-name:var(--font-display)] text-2xl font-bold sm:text-3xl">Ta salle de guerre</h2>
        <p className="mx-auto mt-2 max-w-md text-dim">Entre ton numéro de royaume : face-à-face avec ton adversaire, forces comparées et tout ton historique KvK.</p>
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
            <input value={v} onChange={(e) => setV(e.target.value)} inputMode="numeric" placeholder="265" aria-label="N° de royaume" className="num h-12 w-full rounded-xl border border-line bg-bg/70 pl-9 pr-3 text-lg focus:border-gold focus:outline-none" />
          </label>
          <button className="btn-gold h-12 rounded-xl px-5">Entrer</button>
        </form>
      </div>
    </section>
  );
}

/** Salle de guerre de « mon royaume » : grand face-à-face, comparatif et historique. */
export function WarRoomPanel() {
  const mine = useMyKingdom();
  const [data, setData] = useState<WarRoom | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!mine) return;
    let alive = true;
    fetch(`/api/ui/kvk/kingdom/${mine}`)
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
  }, [mine]);

  if (!mine) return <Picker />;
  if (failed) {
    return (
      <section className="panel px-6 py-8 text-center">
        <p className="text-dim">Pas de données KvK pour le royaume #{mine}.</p>
        <button onClick={() => setMyKingdom(null)} className="mt-3 text-sm text-gold hover:underline">Choisir un autre royaume</button>
      </section>
    );
  }
  if (!data || data.kid !== mine) return <section className="panel h-[28rem] animate-pulse" aria-busy />;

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
        <div className="mb-4 flex items-center justify-between text-xs">
          <span className="font-semibold uppercase tracking-[0.2em] text-gold">Ton affiche{c && ` · saison ${c.season}`}</span>
          <button onClick={() => setMyKingdom(null)} className="text-dim hover:text-ink">Changer de royaume</button>
        </div>

        {c && c.opponent ? (
          <>
            <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-1.5 sm:gap-6">
              <Side row={me} rec={rec} kid={data.kid} won={c.winner === data.kid} prob={c.winner == null ? c.prob : null} />
              <div className="flex flex-col items-center pt-6 sm:pt-8">
                <span className="grid h-11 w-11 place-items-center rounded-full border-2 border-gold/60 bg-bg text-gold shadow-[0_0_30px_-6px_var(--gold)] sm:h-20 sm:w-20">
                  {Glyph.swords("h-5 w-5 sm:h-10 sm:w-10")}
                </span>
                <span className="mt-2 font-[family-name:var(--font-display)] text-lg font-black tracking-widest text-dim">VS</span>
              </div>
              <Side row={opp} rec={data.opponentRecord} kid={c.opponent} right won={c.winner === c.opponent} prob={c.winner == null && c.prob != null ? 1 - c.prob : null} />
            </div>

            {verdict && (
              <p className={`mt-6 text-center font-[family-name:var(--font-display)] text-2xl font-bold sm:text-3xl ${verdict.win ? "gold-text" : "text-dim"}`}>
                {verdict.label}
              </p>
            )}
            {c.winner == null && c.prob != null && (
              <div className="mx-auto mt-6 max-w-2xl">
                <div className="flex h-3 gap-[2px] overflow-hidden rounded-full">
                  <div className="rounded-l-full bg-series-a" style={{ width: `${c.prob * 100}%` }} />
                  <div className="flex-1 rounded-r-full bg-series-b" />
                </div>
                <p className="mt-1.5 text-center text-xs text-dim">chances de victoire {c.frozen ? "(pronostic figé à l'annonce)" : "(pronostic en direct)"}</p>
              </div>
            )}

            {c.myScore != null && c.oppScore != null && (
              <div className="mx-auto mt-6 max-w-2xl rounded-2xl border border-line bg-bg/40 px-4 py-3">
                <p className="text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-dim">Points de préparation</p>
                <div className="mt-2 grid grid-cols-[auto_1fr_auto] items-center gap-3">
                  <span className={`num flex items-center gap-1 text-lg ${c.prepWinner === data.kid ? "font-bold text-ink" : "text-dim"}`}>
                    {c.prepWinner === data.kid && <span className="text-gold">{Glyph.crown("h-4 w-4")}</span>}{formatPower(c.myScore)}
                  </span>
                  <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full" role="img" aria-label="répartition des points de préparation">
                    <div className="bg-series-a" style={{ width: `${(c.myScore / Math.max(1, c.myScore + c.oppScore)) * 100}%` }} />
                    <div className="flex-1 bg-series-b" />
                  </div>
                  <span className={`num flex items-center gap-1 text-lg ${c.prepWinner === c.opponent ? "font-bold text-ink" : "text-dim"}`}>
                    {formatPower(c.oppScore)}{c.prepWinner === c.opponent && <span className="text-gold">{Glyph.crown("h-4 w-4")}</span>}
                  </span>
                </div>
                <p className="mt-1.5 text-center text-[11px] text-dim">
                  {c.prepWinner === data.kid ? "Préparation gagnée : ton royaume attaque." : c.prepWinner ? "Préparation perdue : ton royaume défend." : "Préparation en cours."}
                </p>
              </div>
            )}
          </>
        ) : (
          <p className="py-6 text-center text-dim">Pas encore d&apos;affiche pour #{data.kid} cette saison.</p>
        )}
      </div>

      {me && opp && (
        <div className="relative border-t border-line/70 bg-bg/30 px-5 py-6 sm:px-10">
          <h3 className="mb-4 text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">Face-à-face</h3>
          <ul className="space-y-3">
            <Tape label="Puissance" a={me.power} b={opp.power} fmt={formatPower} />
            <Tape label="Top 100" a={me.top100} b={opp.top100} fmt={formatPower} />
            <Tape label="7 jours" a={me.gain} b={opp.gain} fmt={(v) => `${v >= 0 ? "+" : ""}${formatPower(v)}`} />
            <Tape label="Kills" a={me.kills} b={opp.kills} fmt={formatPower} />
            <Tape label="Actifs" a={me.active} b={opp.active} fmt={(v) => v.toLocaleString("fr-FR")} />
            <Tape label="Elo KvK" a={me.elo} b={opp.elo} fmt={(v) => v.toLocaleString("fr-FR")} />
            <Tape label="Victoires KvK" a={total(rec)} b={total(data.opponentRecord)} fmt={(v) => formatPercent(v)} />
          </ul>
        </div>
      )}

      {data.history.length > 0 && (
        <div className="relative border-t border-line/70 px-5 py-6 sm:px-10">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">Historique KvK de #{data.kid}</h3>
            {rec && (
              <span className="text-xs text-dim">
                <span className="num font-semibold text-ink">{rec.conquests}</span> conquêtes · <span className="num font-semibold text-ink">{rec.defenses}</span> défenses · meilleure série <span className="num font-semibold text-ink">{rec.best}</span>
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
                    title={h.myScore != null && h.oppScore != null ? `Préparation ${formatPower(h.myScore)} – ${formatPower(h.oppScore)}` : undefined}
                  >
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-dim">Saison {h.season}</span>
                    <span className={`mt-1 grid h-8 w-8 place-items-center rounded-full text-sm font-black ${v?.win ? "bg-good/15 text-good" : v ? "bg-critical/15 text-critical" : "bg-line text-dim"}`}>
                      {v ? (v.win ? "V" : "D") : "…"}
                    </span>
                    <span className="num mt-1 text-sm font-semibold text-ink">vs #{h.opponent}</span>
                    <span className="text-[11px] text-dim">{v?.short ?? "en cours"}</span>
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
