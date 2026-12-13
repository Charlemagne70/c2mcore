import Link from "next/link";
import { Card, Empty, td, th, trow } from "@/components/ui";
import { formatCount, formatDate, formatPower } from "@/lib/format";
import { BATTLE_FIELDS, badgeLabel, readEventRuns, readPrep, tierLabel, tierTone } from "@/lib/player-events";

const pending = (checkedAt: Date | null, none: string) =>
  checkedAt ? none : "Pas encore relevé : ouvre cet onglet ou mets la fiche à jour.";

/** Note de préparation KvK (Prep Rating) et performances saison par saison. */
export function PrepCard({ prep, checkedAt }: { prep: unknown; checkedAt: Date | null }) {
  const { rating, seasons } = readPrep(prep);
  return (
    <Card title="Préparation KvK" action={checkedAt && <span className="text-xs text-dim">Relevée le {formatDate(checkedAt)}</span>}>
      {!rating && seasons.length === 0 ? (
        <Empty>{pending(checkedAt, "Aucune préparation KvK relevée pour ce joueur.")}</Empty>
      ) : (
        <div className="space-y-5">
          {rating && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Note de préparation">
                <span className="num text-2xl font-bold text-ink">{rating.rating.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}</span>
                <span className={`ml-2 text-sm font-semibold ${tierTone(rating.tier)}`}>{tierLabel(rating.tier)}</span>
                {rating.provisional && <div className="text-[11px] text-dim">provisoire</div>}
                {rating.nextTier && rating.toNext != null && (
                  <div className="text-[11px] text-dim">
                    encore {rating.toNext.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} pt pour {tierLabel(rating.nextTier)}
                  </div>
                )}
              </Stat>
              {rating.kingdom && (
                <Stat label="Dans le royaume">
                  <span className="num text-xl font-bold text-ink">{rating.kingdom.rank}</span>
                  <span className="text-sm text-dim">e sur {rating.kingdom.of}</span>
                  {rating.topPct != null && <div className="text-[11px] text-dim">top {rating.topPct.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %</div>}
                </Stat>
              )}
              {rating.alliance && (
                <Stat label={`Dans l'alliance${rating.alliance.abbr ? ` [${rating.alliance.abbr}]` : ""}`}>
                  <span className="num text-xl font-bold text-ink">{rating.alliance.rank}</span>
                  <span className="text-sm text-dim">e sur {rating.alliance.of}</span>
                </Stat>
              )}
              <Stat label="Saisons notées">
                <span className="num text-xl font-bold text-ink">{rating.seasons ?? "—"}</span>
                {rating.missed ? <div className="text-[11px] text-dim">{rating.missed} manquée{rating.missed > 1 ? "s" : ""}</div> : null}
                {rating.badges.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {rating.badges.map((b) => (
                      <span key={b} className="rounded-full border border-gold/40 bg-gold/10 px-2 text-[11px] text-gold">{badgeLabel(b)}</span>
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
                    <th className={th}>Saison</th>
                    <th className={th}>Affrontement</th>
                    <th className={`${th} text-right`}>Performance</th>
                    <th className={`${th} text-right`}>Points</th>
                    <th className={`${th} text-right`}>Rang royaume</th>
                    <th className={`${th} text-right`} title="Classement des deux royaumes de l'affrontement">Rang du duel</th>
                    <th className={th}>Rang par jour (duel)</th>
                  </tr>
                </thead>
                <tbody>
                  {seasons.map((s) => (
                    <tr key={s.season} className={trow}>
                      <td className={`${td} num font-semibold`}>S{s.season}</td>
                      <td className={td}>
                        {s.kid != null ? <Link href={`/kingdoms/${s.kid}`} className="text-gold hover:underline">#{s.kid}</Link> : "—"}
                        {s.oppKid != null && <> contre <Link href={`/kingdoms/${s.oppKid}`} className="text-gold hover:underline">#{s.oppKid}</Link></>}
                      </td>
                      <td className={`${td} text-right`}>
                        {s.missed ? (
                          <span className="text-dim">absent</span>
                        ) : (
                          <>
                            <span className="num">{s.perf?.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) ?? "—"}</span>
                            {s.tier && <span className={`ml-1.5 text-xs font-semibold ${tierTone(s.tier)}`}>{tierLabel(s.tier)}</span>}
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
                        {s.daily.length ? s.daily.map((d) => `J${d.day} : ${d.rank ?? "—"}`).join(" · ") : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-[11px] text-dim">
            La note résume l&apos;implication du joueur pendant les 5 jours de préparation KvK des dernières saisons
            (points marqués, présence chaque jour, part du royaume), pondérée par les événements annexes.
          </p>
        </div>
      )}
    </Card>
  );
}

/** Classements du joueur aux événements spéciaux (Compétition d'armement, Projet Officier…). */
export function EventScoresCard({ scores, checkedAt }: { scores: unknown; checkedAt: Date | null }) {
  const runs = readEventRuns(scores);
  return (
    <Card title="Événements spéciaux" action={checkedAt && <span className="text-xs text-dim">Relevés le {formatDate(checkedAt)}</span>}>
      {runs.length === 0 ? (
        <Empty>{pending(checkedAt, "Aucun classement d'événement relevé pour ce joueur.")}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr>
                <th className={th}>Événement</th>
                <th className={th}>Dates</th>
                <th className={`${th} text-right`}>Rang</th>
                <th className={`${th} text-right`}>Meilleur rang</th>
                <th className={`${th} text-right`}>Score</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={`${r.eventId}-${r.startAt?.getTime() ?? 0}`} className={trow}>
                  <td className={`${td} font-semibold text-ink`}>{r.name}</td>
                  <td className={`${td} text-xs text-dim`}>
                    {r.startAt ? formatDate(r.startAt) : "—"}
                    {r.endAt && r.endAt.getTime() - (r.startAt?.getTime() ?? 0) > 86_400_000 && <> → {formatDate(r.endAt)}</>}
                    {r.days > 1 && <div>{r.days} jours relevés</div>}
                  </td>
                  <td className={`${td} num text-right`}>{r.rank ?? "—"}</td>
                  <td className={`${td} num text-right ${r.bestRank != null && r.bestRank <= 10 ? "font-bold text-gold" : ""}`}>{r.bestRank ?? "—"}</td>
                  <td className={`${td} num text-right`}>{formatCount(r.score)}</td>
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
export function BattleRecordCard({ record }: { record: unknown }) {
  const r = record && typeof record === "object" ? (record as Record<string, number>) : null;
  if (!r) return null;
  const rows = BATTLE_FIELDS.filter(([k]) => typeof r[k] === "number");
  return (
    <Card title="Bilan des combats">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {rows.map(([k, label]) => (
          <li key={k} className="rounded-xl border border-line bg-elev/60 px-3 py-2">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-dim">{label}</div>
            <div className="num text-lg font-bold text-ink">{formatCount(r[k])}</div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-elev/60 px-4 py-3">
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">{label}</div>
      <div className="mt-1">{children}</div>
    </div>
  );
}
