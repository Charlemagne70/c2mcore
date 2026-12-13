import Link from "next/link";
import { Card, Empty, td, th, trow } from "@/components/ui";
import { formatCount, formatDate, formatPower } from "@/lib/format";
import { getT } from "@/i18n/server";
import { msg, type T } from "@/i18n/translate";
import { BATTLE_FIELDS, badgeLabel, readEventRuns, readPrep, tierLabel, tierTone } from "@/lib/player-events";

const pending = (t: T, checkedAt: Date | null, none: string) =>
  checkedAt ? t(none) : t("Pas encore relevé : ouvre cet onglet ou mets la fiche à jour.");

/** Note de préparation KvK (Prep Rating) et performances saison par saison. */
export async function PrepCard({ prep, checkedAt }: { prep: unknown; checkedAt: Date | null }) {
  const { t, tag } = await getT();
  const num = (v: number) => v.toLocaleString(tag, { maximumFractionDigits: 1 });
  const tier = (v: string | null) => (v ? t(tierLabel(v)!) : null);
  const { rating, seasons } = readPrep(prep);
  return (
    <Card title={t("Préparation KvK")} action={checkedAt && <span className="text-xs text-dim">{t("Relevée le {date}", { date: formatDate(checkedAt, tag) })}</span>}>
      {!rating && seasons.length === 0 ? (
        <Empty>{pending(t, checkedAt, msg("Aucune préparation KvK relevée pour ce joueur."))}</Empty>
      ) : (
        <div className="space-y-5">
          {rating && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label={t("Note de préparation")}>
                <span className="num text-2xl font-bold text-ink">{num(rating.rating)}</span>
                <span className={`ml-2 text-sm font-semibold ${tierTone(rating.tier)}`}>{tier(rating.tier)}</span>
                {rating.provisional && <div className="text-[11px] text-dim">{t("provisoire")}</div>}
                {rating.nextTier && rating.toNext != null && (
                  <div className="text-[11px] text-dim">
                    {t("encore {pts} pt pour {tier}", { pts: num(rating.toNext), tier: tier(rating.nextTier) ?? "" })}
                  </div>
                )}
              </Stat>
              {rating.kingdom && (
                <Stat label={t("Dans le royaume")}>
                  <span className="num text-xl font-bold text-ink">{rating.kingdom.rank}</span>
                  <span className="text-sm text-dim">{t("e sur {total}", { total: rating.kingdom.of })}</span>
                  {rating.topPct != null && <div className="text-[11px] text-dim">top {num(rating.topPct)} %</div>}
                </Stat>
              )}
              {rating.alliance && (
                <Stat label={`${t("Dans l'alliance")}${rating.alliance.abbr ? ` [${rating.alliance.abbr}]` : ""}`}>
                  <span className="num text-xl font-bold text-ink">{rating.alliance.rank}</span>
                  <span className="text-sm text-dim">{t("e sur {total}", { total: rating.alliance.of })}</span>
                </Stat>
              )}
              <Stat label={t("Saisons notées")}>
                <span className="num text-xl font-bold text-ink">{rating.seasons ?? "—"}</span>
                {rating.missed ? <div className="text-[11px] text-dim">{rating.missed > 1 ? t("{n} manquées", { n: rating.missed }) : t("{n} manquée", { n: rating.missed })}</div> : null}
                {rating.badges.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {rating.badges.map((b) => (
                      <span key={b} className="rounded-full border border-gold/40 bg-gold/10 px-2 text-[11px] text-gold">{t(badgeLabel(b))}</span>
                    ))}
                  </div>
                )}
              </Stat>
            </div>
          )}
          {seasons.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr>
                    <th className={th}>{t("Saison")}</th>
                    <th className={th}>{t("Affrontement")}</th>
                    <th className={`${th} text-right`}>{t("Performance")}</th>
                    <th className={`${th} text-right`}>{t("Points")}</th>
                    <th className={`${th} text-right`}>{t("Rang royaume")}</th>
                    <th className={`${th} text-right`} title={t("Classement des deux royaumes de l'affrontement")}>{t("Rang du duel")}</th>
                    <th className={th}>{t("Rang par jour (duel)")}</th>
                  </tr>
                </thead>
                <tbody>
                  {seasons.map((s) => (
                    <tr key={s.season} className={trow}>
                      <td className={`${td} num font-semibold`}>S{s.season}</td>
                      <td className={td}>
                        {s.kid != null ? <Link href={`/kingdoms/${s.kid}`} className="text-gold hover:underline">#{s.kid}</Link> : "—"}
                        {s.oppKid != null && <> {t("contre")} <Link href={`/kingdoms/${s.oppKid}`} className="text-gold hover:underline">#{s.oppKid}</Link></>}
                      </td>
                      <td className={`${td} text-right`}>
                        {s.missed ? (
                          <span className="text-dim">{t("absent")}</span>
                        ) : (
                          <>
                            <span className="num">{s.perf != null ? num(s.perf) : "—"}</span>
                            {s.tier && <span className={`ml-1.5 text-xs font-semibold ${tierTone(s.tier)}`}>{tier(s.tier)}</span>}
                          </>
                        )}
                      </td>
                      <td className={`${td} num text-right`}>{s.points != null ? formatPower(s.points) : "—"}</td>
                      <td className={`${td} num text-right`}>
                        {s.kingdomRank ?? "—"}
                        {s.kingdomRank != null && s.kingdomRows != null && <span className="text-dim"> / {s.kingdomRows}</span>}
                      </td>
                      <td className={`${td} num text-right`}>{s.overall?.rank ?? "—"}</td>
                      <td className={`${td} num text-xs text-dim`}>
                        {s.daily.length ? s.daily.map((d) => `${t("J{day}", { day: d.day })} : ${d.rank ?? "—"}`).join(" · ") : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-[11px] text-dim">
            {t("La note résume l'implication du joueur pendant les 5 jours de préparation KvK des dernières saisons (points marqués, présence chaque jour, part du royaume), pondérée par les événements annexes.")}
          </p>
        </div>
      )}
    </Card>
  );
}

/** Classements du joueur aux événements spéciaux (Compétition d'armement, Projet Officier…). */
export async function EventScoresCard({ scores, checkedAt }: { scores: unknown; checkedAt: Date | null }) {
  const { t, tag } = await getT();
  const runs = readEventRuns(scores);
  return (
    <Card title={t("Événements spéciaux")} action={checkedAt && <span className="text-xs text-dim">{t("Relevés le {date}", { date: formatDate(checkedAt, tag) })}</span>}>
      {runs.length === 0 ? (
        <Empty>{pending(t, checkedAt, msg("Aucun classement d'événement relevé pour ce joueur."))}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr>
                <th className={th}>{t("Événement")}</th>
                <th className={th}>{t("Dates")}</th>
                <th className={`${th} text-right`}>{t("Rang")}</th>
                <th className={`${th} text-right`}>{t("Meilleur rang")}</th>
                <th className={`${th} text-right`}>{t("Score")}</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={`${r.eventId}-${r.startAt?.getTime() ?? 0}`} className={trow}>
                  <td className={`${td} font-semibold text-ink`}>{r.name}</td>
                  <td className={`${td} text-xs text-dim`}>
                    {r.startAt ? formatDate(r.startAt, tag) : "—"}
                    {r.endAt && r.endAt.getTime() - (r.startAt?.getTime() ?? 0) > 86_400_000 && <> → {formatDate(r.endAt, tag)}</>}
                    {r.days > 1 && <div>{t("{n} jours relevés", { n: r.days })}</div>}
                  </td>
                  <td className={`${td} num text-right`}>{r.rank ?? "—"}</td>
                  <td className={`${td} num text-right ${r.bestRank != null && r.bestRank <= 10 ? "font-bold text-gold" : ""}`}>{r.bestRank ?? "—"}</td>
                  <td className={`${td} num text-right`}>{formatCount(r.score, tag)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** Bilan des combats (victoires, défaites, pertes), quand la source le connaît. */
export async function BattleRecordCard({ record }: { record: unknown }) {
  const { t, tag } = await getT();
  const r = record && typeof record === "object" ? (record as Record<string, number>) : null;
  if (!r) return null;
  const rows = BATTLE_FIELDS.filter(([k]) => typeof r[k] === "number");
  return (
    <Card title={t("Bilan des combats")}>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {rows.map(([k, label]) => (
          <li key={k} className="rounded-xl border border-line bg-elev/60 px-3 py-2">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-dim">{t(label)}</div>
            <div className="num text-lg font-bold text-ink">{formatCount(r[k], tag)}</div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-elev/60 px-4 py-3">
      <div className="hyphens-auto break-words text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">{label}</div>
      <div className="mt-1">{children}</div>
    </div>
  );
}
