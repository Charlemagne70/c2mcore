import Link from "next/link";
import { connection } from "next/server";
import { Countdown } from "@/components/countdown";
import { Glyph } from "@/components/glyphs";
import { KvkBoard, type KvkRow } from "@/components/kvk-board";
import { ConquestChart, HallOfFame, SeasonRecap } from "@/components/kvk/kvk-sections";
import { WarRoomPanel } from "@/components/kvk/war-room";
import { SeasonTimeline } from "@/components/season-timeline";
import { Card, Empty } from "@/components/ui";
import { getCurrentUser, hasKvkTools } from "@/lib/auth/session";
import { getCurrentSeasonPlan } from "@/lib/calendar";
import { prisma } from "@/lib/db";
import { formatDateTime, formatPercent } from "@/lib/format";
import { records, seasonHighlights, seasonSummaries } from "@/lib/kvk/history";
import { brierScore, predictKvk } from "@/lib/kvk/predict";
import { nowMs } from "@/lib/time";
import { getEloTable, getKingdomBoard, getKingdomStrengths, getLatestSeason, getPastMatches } from "@/lib/queries";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("KvK & prédictions") };
}

export default async function KvkPage({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  await connection();
  const { t, tag } = await getT();
  const { k } = await searchParams;
  const focus = k && /^\d{1,5}$/.test(k) && Number(k) > 0 ? Number(k) : null;
  const [season, elo, history, user, plan, past, board] = await Promise.all([
    getLatestSeason(),
    getEloTable(),
    prisma.kvkMatch.findMany({ where: { winnerKingdomId: { not: null }, predictedProbA: { not: null } }, select: { predictedProbA: true, winnerKingdomId: true, kingdomAId: true } }),
    getCurrentUser(),
    getCurrentSeasonPlan(),
    getPastMatches(),
    getKingdomBoard(),
  ]);
  const now = nowMs();

  const results = history.map((m) => ({ predictedProbA: m.predictedProbA!, aWon: m.winnerKingdomId === m.kingdomAId }));
  const brier = brierScore(results);
  const hits = results.filter((r) => (r.predictedProbA >= 0.5) === r.aWon).length;

  const matches = season?.matches ?? [];
  const daysAhead = season ? Math.max(0, (season.startsAt.getTime() - now) / 86_400_000) : 0;
  const strengths = await getKingdomStrengths(matches.flatMap((m) => [m.kingdomAId, m.kingdomBId]), elo);
  const rows: KvkRow[] = matches
    .map((m) => {
      const a = strengths.get(m.kingdomAId);
      const b = strengths.get(m.kingdomBId);
      return {
        id: m.id,
        a: m.kingdomAId,
        b: m.kingdomBId,
        prob: m.predictedProbA ?? (a && b ? predictKvk(a, b, { daysAhead }).probA : null),
        frozen: m.predictedProbA != null,
        scoreA: m.scoreA != null ? Number(m.scoreA) : null,
        scoreB: m.scoreB != null ? Number(m.scoreB) : null,
        winner: m.winnerKingdomId,
        prepWinner: m.prepWinnerId,
        outcome: m.outcome,
        powerA: a ? (a.top100Power ?? a.totalPower) : null,
        powerB: b ? (b.top100Power ?? b.totalPower) : null,
        updatedAt: m.scoresUpdatedAt?.toISOString() ?? null,
      };
    })
    .sort((x, y) => x.a - y.a);

  // Historique toutes saisons
  const summaries = seasonSummaries(past);
  const decided = past.filter((m) => m.winner != null && m.prepWinner != null);
  const conquestRate = decided.length ? decided.filter((m) => m.winner === m.prepWinner).length / decided.length : null;
  const lastFinished = [...summaries].reverse().find((s) => past.some((m) => m.season === s.season && m.winner != null));
  const recapMatches = lastFinished ? past.filter((m) => m.season === lastFinished.season) : [];
  const recs = [...records(past).values()];
  const eloTop = board.filter((r) => r.elo != null).sort((a, b) => b.elo! - a.elo!).map((r) => ({ id: r.id, elo: r.elo!, rank: r.rank }));

  // Prochaine échéance de la saison à venir
  const draw = plan?.drawAt ?? null;
  const battle = plan?.battleAt ?? null;
  const target = draw && draw.getTime() > now ? { at: draw, label: t("Tirage des affiches") } : battle && battle.getTime() > now ? { at: battle, label: t("Bataille") } : null;

  return (
    <div className="space-y-8">
      <section className="panel relative overflow-hidden px-6 py-10 md:px-12 md:py-14">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -left-40 -top-24 h-[28rem] w-[28rem] rounded-full bg-series-a/25 blur-3xl" />
          <div className="absolute -right-40 -top-24 h-[28rem] w-[28rem] rounded-full bg-series-b/25 blur-3xl" />
          <div className="absolute -bottom-40 left-1/2 h-80 w-[40rem] -translate-x-1/2 rounded-full bg-gold/10 blur-3xl" />
          <span className="absolute -right-10 top-1/2 hidden -translate-y-1/2 rotate-12 text-gold/[0.06] lg:block">{Glyph.swords("h-[26rem] w-[26rem]")}</span>
        </div>

        <div className="relative grid items-center gap-10 lg:grid-cols-[1.25fr_1fr]">
          <div>
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">
              <span className="h-px w-8 bg-gradient-to-r from-transparent to-gold" aria-hidden />Kingdom vs Kingdom
            </p>
            <h1 className="mt-4 font-[family-name:var(--font-display)] text-[2.6rem] font-black leading-[1.02] tracking-wide sm:text-6xl md:text-7xl">
              <span className="gold-text animate-sheen">{t("Salle de guerre")}</span>
            </h1>
            <p className="mt-4 max-w-xl text-lg text-dim">
              {t("Ton affiche face-à-face, les pronostics de chaque bataille, {n} saisons d'historique et le panthéon des royaumes.", { n: summaries.length })}
            </p>
            <div className="mt-6 flex flex-wrap gap-2 text-sm">
              <a href="#affiches" className="btn-gold inline-flex items-center gap-2 rounded-xl px-4 py-2.5">{Glyph.swords("h-4 w-4")}{t("Toutes les affiches")}</a>
              <Link href="/kvk/predict" className="inline-flex items-center gap-2 rounded-xl border border-line bg-bg/40 px-4 py-2.5 text-dim transition hover:border-gold hover:text-gold">{Glyph.trend("h-4 w-4")}{t("Simulateur")}</Link>
              <Link href="/calendar" className="inline-flex items-center gap-2 rounded-xl border border-line bg-bg/40 px-4 py-2.5 text-dim transition hover:border-gold hover:text-gold">{Glyph.hourglass("h-4 w-4")}{t("Calendrier")}</Link>
            </div>
          </div>

          {target && plan && (
            <div className="rounded-3xl border border-gold/30 bg-bg/60 p-6 text-center shadow-[0_0_60px_-20px_var(--gold)] backdrop-blur-md">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold">{t("Saison {n}", { n: plan.number })} · {target.label}</p>
              <div className="mt-4 flex justify-center [&_span.text-2xl]:text-3xl sm:[&_span.text-2xl]:text-4xl">
                <Countdown to={target.at.toISOString()} />
              </div>
              <p className="mt-3 text-xs text-dim">{formatDateTime(target.at, tag)}{target.at === draw && ` · ${t("estimation")}`}</p>
              <a href="/kvk/agenda.ics" className="mt-4 inline-flex items-center gap-2 rounded-lg border border-gold/40 px-3 py-1.5 text-xs font-semibold text-gold transition hover:bg-gold/10">
                {Glyph.hourglass("h-3.5 w-3.5")}{t("Ajouter à mon agenda")}
              </a>
            </div>
          )}
        </div>

        {plan && (
          <div className="relative mt-10 rounded-2xl border border-line bg-bg/40 px-4 py-6 backdrop-blur sm:px-8">
            <SeasonTimeline season={plan} now={new Date(now)} />
          </div>
        )}

        <dl className="relative mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line/60 md:grid-cols-4">
          {(
            [
              [t("Saisons archivées"), summaries.length.toLocaleString(tag), `S${summaries[0]?.season ?? "?"} → S${summaries.at(-1)?.season ?? "?"}`],
              [t("Batailles jouées"), decided.length.toLocaleString(tag), t("issue connue")],
              [t("Taux de conquête"), conquestRate != null ? formatPercent(conquestRate, 0, tag) : "—", t("l'attaquant l'emporte")],
              [t("Précision du modèle"), results.length ? formatPercent(hits / results.length, 0, tag) : "—", t("{n} pronostics figés · Brier {b}", { n: results.length, b: brier != null ? brier.toFixed(3) : "—" })],
            ] as const
          ).map(([label, value, hint]) => (
            <div key={label} className="bg-bg/70 px-4 py-3 backdrop-blur">
              <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-dim">{label}</dt>
              <dd className="num mt-1 text-2xl font-black text-ink">{value}</dd>
              <dd className="text-[11px] text-dim">{hint}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div id="salle" className="scroll-mt-24">
        <WarRoomPanel focus={focus} />
      </div>

      {lastFinished && <SeasonRecap season={lastFinished.season} matches={recapMatches} highlights={seasonHighlights(recapMatches)} />}

      <ConquestChart seasons={summaries} />

      <HallOfFame records={recs} elo={eloTop} />

      <div id="affiches" className="scroll-mt-24">
        <Card title={season ? t("Affiches de la saison {n}", { n: season.number }) : t("Affiches")}>
          {rows.length === 0 ? <Empty>{t("Aucune affiche enregistrée pour l'instant : elles arrivent avec la synchro KvK.")}</Empty> : <KvkBoard rows={rows} premium={hasKvkTools(user)} pinMine={false} />}
        </Card>
      </div>
    </div>
  );
}
