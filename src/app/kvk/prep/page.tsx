import Link from "next/link";
import { connection } from "next/server";
import { Countdown } from "@/components/countdown";
import { Glyph } from "@/components/glyphs";
import { PrepSimulator } from "@/components/kvk/prep-simulator";
import { KingdomPicker } from "@/components/my-kingdom";
import { PremiumGate } from "@/components/premium";
import { Empty } from "@/components/ui";
import { getCurrentUser, hasKvkTools, KVK_TOOLS_OPEN } from "@/lib/auth/session";
import { getCurrentSeasonPlan } from "@/lib/calendar";
import { prisma } from "@/lib/db";
import { formatPercent, formatPower } from "@/lib/format";
import { forecastNextKvk } from "@/lib/kvk/forecast";
import { predictKvk } from "@/lib/kvk/predict";
import { DAY_INFO, ITEMS, MILESTONES, prepDays } from "@/lib/kvk/prep";
import { getEloTable, getKingdomBoard, getKingdomStrengths } from "@/lib/queries";
import { nowMs } from "@/lib/time";

export const metadata = { title: "Atelier KvK : prévision, planning et simulateur" };

const dayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const tone = (p: number) => (p >= 0.55 ? "text-good" : p <= 0.45 ? "text-critical" : "text-gold");
const short = (v: number) => (v >= 1e3 ? `${(v / 1e3).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} k` : String(v));

function Section({ n, title, sub, children, id }: { n: number; title: string; sub: string; children: React.ReactNode; id: string }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-4">
      <div className="flex items-end gap-4">
        <span className="font-[family-name:var(--font-display)] text-5xl font-black leading-none text-gold/25">{String(n).padStart(2, "0")}</span>
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-wide sm:text-3xl">{title}</h2>
          <p className="text-sm text-dim">{sub}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export default async function PrepPage({ searchParams }: { searchParams: Promise<{ kid?: string }> }) {
  await connection();
  const user = await getCurrentUser();
  const { kid: raw = "" } = await searchParams;
  const kid = /^\d{1,5}$/.test(raw) && Number(raw) > 0 ? Number(raw) : null;
  const [plan, board] = await Promise.all([getCurrentSeasonPlan(), getKingdomBoard()]);
  const now = nowMs();
  const open = hasKvkTools(user);

  const days = plan?.battleAt ? prepDays(plan.battleAt) : null;
  const today = days?.find((d) => now >= d.start.getTime() && now < d.end.getTime())?.day ?? null;
  const drawAt = plan?.drawAt ?? null;
  const nextStep = drawAt && drawAt.getTime() > now ? { at: drawAt, label: "Tirage des affiches" } : days && days[0].start.getTime() > now ? { at: days[0].start, label: "Début de la préparation" } : plan?.battleAt && plan.battleAt.getTime() > now ? { at: plan.battleAt, label: "Bataille" } : null;

  // Prévision du royaume choisi
  const me = kid ? board.find((r) => r.id === kid) ?? null : null;
  const daysAhead = plan?.battleAt ? Math.max(0, (plan.battleAt.getTime() - now) / 86_400_000) : 0;
  const forecast = open && me ? forecastNextKvk(me, board, daysAhead) : null;
  const drawn = open && kid && plan ? await prisma.kvkMatch.findFirst({ where: { seasonId: plan.id, OR: [{ kingdomAId: kid }, { kingdomBId: kid }] } }) : null;
  let drawnProb: number | null = null;
  const opponentId = drawn ? (drawn.kingdomAId === kid ? drawn.kingdomBId : drawn.kingdomAId) : null;
  if (drawn && kid && opponentId) {
    const s = await getKingdomStrengths([kid, opponentId], await getEloTable());
    const a = s.get(kid);
    const b = s.get(opponentId);
    if (a && b) drawnProb = predictKvk(a, b, { daysAhead }).probA;
  }
  const opponent = opponentId ? board.find((r) => r.id === opponentId) ?? null : null;

  return (
    <div className="space-y-12">
      {/* Bandeau */}
      <section className="relative overflow-hidden rounded-3xl border border-line bg-elev px-5 py-10 sm:px-10">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-32 right-0 h-72 w-72 rounded-full bg-gold/10 blur-3xl" />
          <span className="absolute -right-8 -bottom-10 hidden rotate-12 text-gold/[0.06] md:block">{Glyph.castle("h-80 w-80")}</span>
        </div>
        <div className="relative grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">
              <Link href="/kvk" className="hover:underline">KvK</Link> <span className="text-dim">/</span> Atelier
              <span className="rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[10px] tracking-[0.15em]">Premium{KVK_TOOLS_OPEN ? " · offert" : ""}</span>
            </p>
            <h1 className="mt-3 font-[family-name:var(--font-display)] text-4xl font-black leading-tight tracking-wide sm:text-6xl">
              <span className="gold-text animate-sheen">Atelier de guerre</span>
            </h1>
            <p className="mt-3 max-w-xl text-dim">Qui ton royaume risque d&apos;affronter, quoi faire chaque jour de la préparation, et combien de points ton inventaire peut rapporter.</p>
            <nav className="mt-5 flex flex-wrap gap-2 text-sm">
              <a href="#prevision" className="btn-gold rounded-xl px-4 py-2">Prévision</a>
              <a href="#planning" className="rounded-xl border border-line bg-bg/40 px-4 py-2 text-dim hover:border-gold hover:text-gold">Quoi faire quel jour</a>
              <a href="#simulateur" className="rounded-xl border border-line bg-bg/40 px-4 py-2 text-dim hover:border-gold hover:text-gold">Simulateur de points</a>
            </nav>
          </div>
          {plan && nextStep && (
            <div className="rounded-3xl border border-gold/30 bg-bg/60 p-6 text-center backdrop-blur-md">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold">Saison {plan.number} · {nextStep.label}</p>
              <div className="mt-3 flex justify-center"><Countdown to={nextStep.at.toISOString()} /></div>
              {days && <p className="mt-3 text-xs text-dim">Préparation du {dayFmt.format(days[0].start)} au {dayFmt.format(days[4].start)} (dates UTC estimées)</p>}
            </div>
          )}
        </div>
      </section>

      {!open ? (
        <PremiumGate user={user} feature="L'atelier KvK" next="/kvk/prep" />
      ) : (
        <>
          {/* 1. Prévision */}
          <Section id="prevision" n={1} title="Prévision du prochain KvK" sub="Royaume par royaume, avant et après le tirage.">
            <div className="panel space-y-5 p-4 sm:p-6">
              <KingdomPicker key={kid ?? 0} current={kid} />
              {!kid ? (
                <Empty>Indique ton numéro de royaume pour voir sa prévision.</Empty>
              ) : !me ? (
                <Empty>Pas encore de relevé pour le royaume #{kid}.</Empty>
              ) : drawn && opponentId ? (
                <div className="grid gap-4 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                  <div className="text-center"><p className="text-xs uppercase tracking-[0.2em] text-dim">Ton royaume</p><p className="num text-4xl font-black text-gold">#{kid}</p><p className="num text-sm text-dim">Top 100 : {formatPower(me.top100)}</p></div>
                  <div className="text-center"><p className="text-xs text-dim">Affiche tirée</p><p className="num text-3xl font-black">{drawnProb != null ? formatPercent(drawnProb) : "VS"}</p><p className="text-xs text-dim">chance de victoire</p></div>
                  <div className="text-center"><p className="text-xs uppercase tracking-[0.2em] text-dim">Adversaire</p><p className="num text-4xl font-black">#{opponentId}</p><p className="num text-sm text-dim">Top 100 : {formatPower(opponent?.top100 ?? null)}</p></div>
                  <Link href={`/kvk?k=${kid}#salle`} className="btn-gold justify-self-center rounded-xl px-4 py-2 text-sm sm:col-span-3">Ouvrir la salle de guerre →</Link>
                </div>
              ) : !forecast ? (
                <Empty>Pas assez de royaumes du même âge mesurés pour une prévision.</Empty>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="tile p-4">
                      <p className="text-[11px] uppercase tracking-[0.18em] text-dim">Chance de victoire attendue</p>
                      <p className={`num mt-1 text-4xl font-black ${tone(forecast.expectedWin)}`}>{formatPercent(forecast.expectedWin)}</p>
                      <p className="text-xs text-dim">moyenne pondérée des adversaires possibles</p>
                    </div>
                    <div className="tile p-4">
                      <p className="text-[11px] uppercase tracking-[0.18em] text-dim">Rang dans ta tranche d&apos;âge</p>
                      <p className="num mt-1 text-4xl font-black">{forecast.rankInPool}<span className="text-lg text-dim"> / {forecast.pool + 1}</span></p>
                      <p className="text-xs text-dim">royaumes ouverts à ±40 jours, classés par top 100</p>
                    </div>
                    <div className="tile p-4">
                      <p className="text-[11px] uppercase tracking-[0.18em] text-dim">Ton top 100</p>
                      <p className="num mt-1 text-4xl font-black">{formatPower(me.top100)}</p>
                      <p className="text-xs text-dim">{me.pct != null ? `${me.pct >= 0 ? "+" : ""}${formatPercent(me.pct, 1)} sur 7 jours` : "progression inconnue"}</p>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold">Adversaires les plus probables</h3>
                    <p className="text-xs text-dim">Ces {forecast.candidates.length} royaumes réunissent <span className="num text-ink">{formatPercent(forecast.candidates.reduce((s, c) => s + c.weight, 0))}</span> de la vraisemblance sur {forecast.pool} possibles. Le tirage associe des royaumes d&apos;âge et de top 100 voisins. Le vrai adversaire est rarement le 1er de la liste : c&apos;est une estimation, pas une annonce.</p>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full min-w-[520px] text-sm">
                        <thead>
                          <tr className="text-left text-[11px] uppercase tracking-[0.12em] text-dim">
                            <th className="py-2 pr-3">Royaume</th><th className="px-3 py-2">Vraisemblance</th><th className="px-3 py-2 text-right">Top 100</th><th className="px-3 py-2 text-right">Âge</th><th className="py-2 pl-3 text-right">Ta chance</th>
                          </tr>
                        </thead>
                        <tbody>
                          {forecast.candidates.map((c) => {
                            const maxW = forecast.candidates[0].weight;
                            return (
                              <tr key={c.id} className="border-t border-line-soft">
                                <td className="py-2 pr-3"><Link href={`/kvk?k=${c.id}#salle`} className="num font-semibold hover:text-gold">#{c.id}</Link></td>
                                <td className="px-3 py-2">
                                  <div className="flex items-center gap-2">
                                    <div className="h-2 w-24 rounded-full bg-elev-2"><div className="h-full rounded-full bg-gold/70" style={{ width: `${(c.weight / maxW) * 100}%` }} /></div>
                                    <span className="num whitespace-nowrap text-xs text-dim">{formatPercent(c.weight, 1)}</span>
                                  </div>
                                </td>
                                <td className="num px-3 py-2 text-right">{formatPower(c.top100)} <span className="text-xs text-dim">({c.powerRatio >= 1 ? "+" : ""}{formatPercent(c.powerRatio - 1)})</span></td>
                                <td className="num px-3 py-2 text-right text-dim">{c.ageDiffDays === 0 ? "même jour" : `${c.ageDiffDays > 0 ? "+" : "−"}${Math.abs(Math.round(c.ageDiffDays))} j`}</td>
                                <td className={`num py-2 pl-3 text-right font-semibold ${tone(c.prob)}`}>{formatPercent(c.prob)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {drawAt && <p className="mt-3 text-xs text-dim">Après le tirage ({dayFmt.format(drawAt)}), cette section affiche ton vrai adversaire.</p>}
                  </div>
                </>
              )}
            </div>
          </Section>

          {/* 2. Planning */}
          <Section id="planning" n={2} title="Quoi faire quel jour" sub="Les 5 jours de préparation, leurs objets qui rapportent et leurs paliers.">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              {([1, 2, 3, 4, 5] as const).map((d) => {
                const info = DAY_INFO[d];
                const items = ITEMS.filter((i) => i.days.includes(d) && i.group !== "troops").sort((a, b) => (b.perMinuteFromHours ? b.points * 60 : b.points) - (a.perMinuteFromHours ? a.points * 60 : a.points));
                const isToday = today === d;
                return (
                  <article key={d} className={`panel flex flex-col p-4 ${isToday ? "ring-2 ring-gold" : ""}`}>
                    <div className="flex items-center justify-between">
                      <span className="font-[family-name:var(--font-display)] text-3xl font-black text-gold">J{d}</span>
                      <span className="text-right text-xs text-dim">{days ? dayFmt.format(days[d - 1].start) : ""}{isToday && <span className="ml-1 rounded-full bg-gold px-1.5 py-0.5 font-semibold text-bg">aujourd&apos;hui</span>}</span>
                    </div>
                    <h3 className="mt-1 font-semibold leading-snug">{info.name}</h3>
                    <p className="text-xs text-dim">{info.focus}</p>
                    <ul className="mt-3 space-y-1 text-xs">
                      {d === 4 && <li className="flex justify-between gap-2"><span>Troupes entraînées</span><span className="num shrink-0 text-dim">3 à 75</span></li>}
                      {items.slice(0, d === 4 ? 4 : 6).map((i) => (
                        <li key={i.key} className="flex justify-between gap-2">
                          <span className="min-w-0">{i.label}{i.days.length === 1 && <span className="ml-1 text-gold" title="Ne rapporte que ce jour-là">★</span>}</span>
                          <span className="num shrink-0 text-dim">{i.perMinuteFromHours ? `${i.points}/min` : short(i.points)}</span>
                        </li>
                      ))}
                    </ul>
                    <ul className="mt-3 space-y-1 border-t border-line-soft pt-3 text-xs text-dim">
                      {info.tips.map((t) => <li key={t}>• {t}</li>)}
                    </ul>
                    <p className="mt-auto pt-3 text-[11px] text-dim">Paliers : <span className="num text-ink">{MILESTONES[d].map(short).join(" · ")}</span></p>
                  </article>
                );
              })}
            </div>
            <p className="text-xs text-dim">★ ne rapporte que ce jour-là. Les accélérateurs ne comptent pas au jour 4 ; objets sans points : XP de héros et d&apos;équipement, nourriture des familiers, endurance, clés, coffres.</p>
          </Section>

          {/* 3. Simulateur */}
          <Section id="simulateur" n={3} title="Simulateur de points" sub="Saisis ce que tu as en stock : le simulateur répartit tout sur les 5 jours.">
            <PrepSimulator />
            <p className="text-xs text-dim">Barème relevé par la communauté. Les valeurs « indicatif » sont déduites : corrige-les avec « Modifier le barème » si ton jeu affiche autre chose.</p>
          </Section>
        </>
      )}
    </div>
  );
}
