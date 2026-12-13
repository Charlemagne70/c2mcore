"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/icons";
import { Card, Empty, td, th, trow } from "@/components/ui";
import { formatCount, formatPower } from "@/lib/format";
import type { BoardEntry, KingdomEvents, TyrantDivision, WarPrep } from "@/lib/kingdom-live";
import { useLocale, useT } from "@/i18n/client";

interface Live {
  events: KingdomEvents | null;
  prep: WarPrep | null;
  tyrant: (TyrantDivision & { kid: number; crowns: number }) | null;
}

const day = (tag: string, t: number | null) =>
  t ? new Intl.DateTimeFormat(tag, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(t)) : "—";
const dayTime = (tag: string, t: number | null) =>
  t ? new Intl.DateTimeFormat(tag, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(t)) + " UTC" : "—";

/**
 * Sections « en direct » d'une page royaume (relues à la source à l'affichage) :
 * événements spéciaux, course de préparation KvK et division Flamedragon Tyrant.
 */
export function KingdomLive({ kid }: { kid: number }) {
  const t = useT();
  const [data, setData] = useState<Live | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/ui/kingdoms/${kid}/live`)
      .then((r) => r.json() as Promise<Partial<Live> & { ok?: boolean }>)
      .then((b) => {
        if (cancelled) return;
        if (!b.ok) setFailed(true);
        else setData({ events: b.events ?? null, prep: b.prep ?? null, tyrant: b.tyrant ?? null });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [kid]);

  if (failed) return null;
  if (!data) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-dim">
        <span aria-hidden className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-gold/30 border-t-gold" />
        {t("Chargement des événements, de la préparation KvK et du Tyrant…")}
      </p>
    );
  }
  return (
    <div className="space-y-6">
      {data.prep && <PrepRace prep={data.prep} />}
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">{data.events && <SpecialEvents events={data.events} kid={kid} />}</div>
        <div className="lg:col-span-2">{data.tyrant && <TyrantDivisionCard d={data.tyrant} />}</div>
      </div>
    </div>
  );
}

function Board({ entries, kid, scoreLabel }: { entries: BoardEntry[]; kid?: number; scoreLabel?: string }) {
  const t = useT();
  const { tag } = useLocale();
  return (
    <table className="w-full text-sm">
      <thead>
        <tr>
          <th className={th}>#</th>
          <th className={th}>{t("Joueur")}</th>
          <th className={`${th} text-right`}>{scoreLabel ?? t("Score")}</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((e) => (
          <tr key={`${e.rank}-${e.playerId}`} className={trow}>
            <td className={`${td} num w-8 ${e.rank <= 3 ? "font-bold text-gold" : "text-dim"}`}>{e.rank}</td>
            <td className={`${td} max-w-0`}>
              <span className="block truncate">
                {e.alliance && <span className="text-ink/70">[{e.alliance}] </span>}
                {e.playerId ? <Link href={`/players/${e.playerId}`} className="font-semibold text-ink hover:text-gold">{e.name}</Link> : e.name}
                {e.kingdomId != null && e.kingdomId !== kid && <span className="ml-1.5 text-xs text-dim">#{e.kingdomId}</span>}
              </span>
            </td>
            <td className={`${td} num text-right`}>{formatCount(e.score, tag)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Événements spéciaux en cours ou récents, avec leur dernier classement. */
function SpecialEvents({ events, kid }: { events: KingdomEvents; kid: number }) {
  const t = useT();
  const { tag } = useLocale();
  const [open, setOpen] = useState(0);
  const list = events.events;
  const ev = list[open];
  return (
    <Card title={t("Événements spéciaux")}>
      {list.length === 0 ? (
        <Empty>{t("Aucun événement spécial relevé ces 7 derniers jours.")}</Empty>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2" role="tablist">
            {list.map((e, i) => (
              <button
                key={`${e.id}-${e.startAt}`}
                role="tab"
                aria-selected={i === open}
                onClick={() => setOpen(i)}
                className={`rounded-full border px-3 py-1 text-xs ${i === open ? "border-gold bg-gold/10 text-gold" : "border-line text-dim hover:border-gold/60 hover:text-ink"}`}
              >
                {e.running && <span aria-hidden className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-good align-middle" />}
                {e.name} · {day(tag, e.startAt)}
              </button>
            ))}
          </div>
          {ev && (
            <>
              <p className="mb-3 text-xs text-dim">
                {ev.running ? t("En cours") : t("Terminé")} · {t("du {from} au {to}", { from: day(tag, ev.startAt), to: day(tag, ev.endAt) })}
                {ev.capturedAt && <> · {ev.final ? t("classement final relevé le {date}", { date: dayTime(tag, ev.capturedAt) }) : t("classement provisoire relevé le {date}", { date: dayTime(tag, ev.capturedAt) })}</>}
                {ev.cutoff && <> · {t("place {rank} : {score} pts", { rank: ev.cutoff.rank, score: formatCount(ev.cutoff.score, tag) })}</>}
              </p>
              {ev.entries.length === 0 ? <Empty>{t("Classement pas encore relevé.")}</Empty> : <Board entries={ev.entries} kid={kid} />}
            </>
          )}
        </>
      )}
      {events.upcoming.length > 0 && (
        <p className="mt-4 text-xs text-dim">
          {t("À venir :")} {events.upcoming.map((u) => `${u.name} (${day(tag, u.startAt)})`).join(" · ")}
        </p>
      )}
    </Card>
  );
}

/** Course de préparation KvK : points cumulés des deux royaumes, jour par jour. */
function PrepRace({ prep }: { prep: WarPrep }) {
  const a = prep.totals.kid ?? 0;
  const b = prep.totals.opponent ?? 0;
  const share = a + b > 0 ? (a / (a + b)) * 100 : 50;
  const t = useT();
  const { tag } = useLocale();
  const status = prep.active ? t("Jour {day} sur {total}", { day: prep.day ?? "?", total: prep.daysTotal ?? 5 }) : prep.phase === "done" ? t("Préparation terminée") : t("Hors préparation");
  return (
    <Card title={`${t("Préparation KvK")}${prep.season ? ` · ${t("saison {n}", { n: prep.season })}` : ""}`} action={<span className="text-xs text-dim">{status}</span>}>
      {prep.opponent == null ? (
        <Empty>{t("Pas d'adversaire connu pour cette saison.")}</Empty>
      ) : (
        <div className="space-y-5">
          <div>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold text-ink">
                #{prep.kid} <span className="num ml-1 text-gold">{formatPower(a)}</span>
                {prep.winner === prep.kid && <span className="ml-2 text-xs text-good">🏆 {t("gagne la préparation")}</span>}
              </span>
              <span className="text-right font-semibold text-ink">
                {prep.winner === prep.opponent && <span className="mr-2 text-xs text-good">🏆 {t("gagne la préparation")}</span>}
                <span className="num mr-1 text-series-b">{formatPower(b)}</span>
                <Link href={`/kingdoms/${prep.opponent}`} className="hover:text-gold">#{prep.opponent}</Link>
              </span>
            </div>
            <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-line/60" role="img" aria-label={`#${prep.kid} ${t("{pct} % des points", { pct: Math.round(share) })}`}>
              <span className="h-full bg-gold" style={{ width: `${share}%` }} />
              <span className="ml-0.5 h-full flex-1 bg-series-b" />
            </div>
            {prep.battleAt && <p className="mt-2 text-xs text-dim">{t("Bataille le {date}", { date: dayTime(tag, prep.battleAt) })}</p>}
          </div>

          {prep.days.length > 0 && (
            <div className="grid grid-cols-5 gap-2">
              {prep.days.map((d) => (
                <div key={d.stage} className={`rounded-lg border px-2 py-2 text-center ${d.state === "done" ? "border-line" : "border-dashed border-line/70"}`}>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-dim">{t("Jour {n}", { n: d.stage })}</div>
                  <div className={`num text-sm font-semibold ${d.leader === prep.kid ? "text-gold" : "text-ink"}`}>{formatPower(d.kid)}</div>
                  <div className={`num text-xs ${d.leader === prep.opponent ? "text-series-b" : "text-dim"}`}>{formatPower(d.opponent)}</div>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            {prep.board && (
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-dim">
                  {t("Meilleurs contributeurs (deux royaumes)")}{prep.board.final ? "" : ` · ${t("provisoire")}`}
                </h3>
                <Board entries={prep.board.entries.slice(0, 15)} kid={prep.kid} scoreLabel={t("Points")} />
              </div>
            )}
            {prep.history.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-dim">{t("Préparations précédentes")}</h3>
                <table className="w-full text-sm">
                  <tbody>
                    {prep.history.map((h) => (
                      <tr key={h.season} className={trow}>
                        <td className={`${td} num font-semibold`}>S{h.season}</td>
                        <td className={td}>
                          {t("contre")} {h.opponent != null ? <Link href={`/kingdoms/${h.opponent}`} className="text-gold hover:underline">#{h.opponent}</Link> : "?"}
                        </td>
                        <td className={`${td} num text-right`}>
                          {formatPower(h.points)} – {formatPower(h.opponentPoints)}
                        </td>
                        <td className={`${td} text-right text-xs`}>
                          {h.winner == null ? <span className="text-dim">—</span> : h.winner === prep.kid ? <span className="text-good">{t("gagnée")}</span> : <span className="text-critical">{t("perdue")}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

/** Division Flamedragon Tyrant du royaume et son Tyran régnant. */
function TyrantDivisionCard({ d }: { d: TyrantDivision & { kid: number; crowns: number } }) {
  const t = useT();
  const { tag } = useLocale();
  return (
    <Card title="Flamedragon Tyrant" action={<Link href={`/tyrant?g=${d.groupId}`} className="text-xs text-gold">{t("Division {n}", { n: d.groupId })} →</Link>}>
      <p className="mb-3 text-xs text-dim">
        {t("Division {n}", { n: d.groupId })} · {t("royaumes #{min} à #{max}", { min: d.kidMin ?? "?", max: d.kidMax ?? "?" })}
        {d.crowns > 0 && <> · <span className="text-gold">{d.crowns > 1 ? t("{n} couronnes pour ce royaume", { n: d.crowns }) : t("{n} couronne pour ce royaume", { n: d.crowns })}</span></>}
      </p>
      {d.tyrant ? (
        <div className="flex items-center gap-3 rounded-xl border border-gold/40 bg-gold/5 px-4 py-3">
          <Avatar src={d.tyrant.avatar} name={d.tyrant.name} size="md" ring />
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold">👑 {t("Tyran régnant")}</div>
            <div className="truncate font-semibold text-ink">
              {d.tyrant.alliance && <span className="text-ink/70">[{d.tyrant.alliance}] </span>}
              {d.tyrant.playerId ? <Link href={`/players/${d.tyrant.playerId}`} className="hover:text-gold">{d.tyrant.name}</Link> : d.tyrant.name}
            </div>
            <div className="text-xs text-dim">
              {d.tyrant.kingdomId != null && <Link href={`/kingdoms/${d.tyrant.kingdomId}`} className="hover:text-gold">#{d.tyrant.kingdomId}</Link>}
              {d.tyrant.crownedAt && <> · {t("couronné le {date}", { date: day(tag, d.tyrant.crownedAt) })}</>}
            </div>
          </div>
        </div>
      ) : (
        <Empty>{t("Pas de Tyran couronné dans cette division.")}</Empty>
      )}
    </Card>
  );
}
