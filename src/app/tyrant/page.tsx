import Link from "next/link";
import { connection } from "next/server";
import { Avatar } from "@/components/icons";
import { Card, Empty, PageTitle, td, th, trow } from "@/components/ui";
import { formatPower } from "@/lib/format";
import type { Tyrant } from "@/lib/kingdom-live";
import { within } from "@/lib/sync/budget";
import { tyrantGroup, tyrantOverview } from "@/lib/sync/kingdom-live";
import { nowMs } from "@/lib/time";

export const metadata = { title: "Flamedragon Tyrant" };

const day = (t: number | null) => (t ? new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(t)) : "—");
const short = (t: number | null) => (t ? new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(t)) : "—");

const STATUS: Record<string, string> = { upcoming: "à venir", running: "en cours", live: "en cours", ended: "terminé", done: "terminé" };

function TyrantName({ t }: { t: Tyrant }) {
  return (
    <span className="min-w-0 truncate">
      {t.alliance && <span className="text-ink/70">[{t.alliance}] </span>}
      {t.playerId ? <Link href={`/players/${t.playerId}`} className="font-semibold text-ink hover:text-gold">{t.name}</Link> : <span className="font-semibold">{t.name}</span>}
    </span>
  );
}

export default async function TyrantPage({ searchParams }: { searchParams: Promise<{ g?: string }> }) {
  await connection();
  const { g } = await searchParams;
  const groupId = g && /^\d{1,3}$/.test(g) ? Number(g) : null;
  const [overview, group] = await Promise.all([
    within(tyrantOverview(), 12_000, null),
    groupId != null ? within(tyrantGroup(groupId), 12_000, null) : Promise.resolve(null),
  ]);
  const now = nowMs();

  return (
    <div className="space-y-6">
      <PageTitle kicker="Événement" title={<>Flamedragon <span className="text-gold">Tyrant</span></>}>
        <span className="text-sm text-dim">
          {overview?.phase ? <>Phase actuelle : <b className="text-ink">{overview.phase.label}</b>{overview.phase.stateEndAt && overview.phase.stateEndAt > now && <> jusqu&apos;au {short(overview.phase.stateEndAt)}</>}</> : "Données indisponibles pour le moment."}
        </span>
      </PageTitle>

      {overview && overview.schedule.length > 0 && (
        <Card title="Programme">
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {overview.schedule.map((e) => (
              <li key={e.name + e.startAt} className="rounded-xl border border-line bg-elev/60 px-4 py-2.5">
                <div className="font-semibold text-ink">{e.name}</div>
                <div className="text-xs text-dim">
                  {short(e.startAt)} → {short(e.endAt)}
                  {e.status && <> · {STATUS[e.status] ?? e.status}</>}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {group && (
        <Card title={`Division ${group.division.groupId} · royaumes #${group.division.kidMin} à #${group.division.kidMax}`} action={<Link href="/tyrant" className="text-xs text-gold">Toutes les divisions →</Link>}>
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-dim">Hall des Tyrans</h3>
              {group.hall.length === 0 ? (
                <Empty>Aucun règne relevé.</Empty>
              ) : (
                <ul className="space-y-2">
                  {group.hall.map((t, i) => (
                    <li key={`${t.playerId}-${t.hallSeason}-${i}`} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${i === 0 ? "border-gold/40 bg-gold/5" : "border-line"}`}>
                      <Avatar src={t.avatar} name={t.name} size="sm" ring={i === 0} />
                      <div className="min-w-0 flex-1">
                        <div className="flex"><TyrantName t={t} /></div>
                        <div className="text-xs text-dim">
                          {t.hallSeason != null && <>Édition {t.hallSeason} · </>}
                          {t.kingdomId != null && <Link href={`/kingdoms/${t.kingdomId}`} className="hover:text-gold">#{t.kingdomId}</Link>}
                          {t.crownedAt && <> · couronné le {day(t.crownedAt)}</>}
                        </div>
                      </div>
                      {i === 0 && <span aria-hidden className="text-lg">👑</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-dim">Royaumes de la division</h3>
              <div className="max-h-[32rem] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className={th}>Royaume</th>
                      <th className={`${th} text-right`}>N°1 (puissance)</th>
                      <th className={`${th} text-right`}>Joueurs</th>
                      <th className={`${th} text-right`}>👑</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...group.kingdoms].sort((a, b) => b.crowns - a.crowns || (b.topPower ?? 0) - (a.topPower ?? 0)).map((k) => (
                      <tr key={k.kid} className={trow}>
                        <td className={td}><Link href={`/kingdoms/${k.kid}`} className="font-semibold text-gold hover:underline">#{k.kid}</Link></td>
                        <td className={`${td} num text-right`}>{formatPower(k.topPower)}</td>
                        <td className={`${td} num text-right`}>{k.players ?? "—"}</td>
                        <td className={`${td} num text-right ${k.crowns ? "font-bold text-gold" : "text-dim"}`}>{k.crowns || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </Card>
      )}

      <Card title={`Divisions${overview ? ` (${overview.divisions.length})` : ""}`}>
        {!overview || overview.divisions.length === 0 ? (
          <Empty>Aucune division connue pour le moment.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr>
                  <th className={th}>Division</th>
                  <th className={th}>Royaumes</th>
                  <th className={th}>Tyran régnant</th>
                  <th className={`${th} text-right`}>Règnes</th>
                </tr>
              </thead>
              <tbody>
                {overview.divisions.map((d) => (
                  <tr key={d.groupId} className={`${trow} ${d.groupId === groupId ? "bg-gold/[0.06]" : ""}`}>
                    <td className={td}><Link href={`/tyrant?g=${d.groupId}`} className="font-semibold text-gold hover:underline">Division {d.groupId}</Link></td>
                    <td className={`${td} num text-dim`}>#{d.kidMin} – #{d.kidMax}</td>
                    <td className={td}>
                      {d.tyrant ? (
                        <span className="flex items-center gap-2">
                          <Avatar src={d.tyrant.avatar} name={d.tyrant.name} size="xs" />
                          <TyrantName t={d.tyrant} />
                          {d.tyrant.kingdomId != null && <Link href={`/kingdoms/${d.tyrant.kingdomId}`} className="shrink-0 text-xs text-dim hover:text-gold">#{d.tyrant.kingdomId}</Link>}
                        </span>
                      ) : (
                        <span className="text-dim">—</span>
                      )}
                    </td>
                    <td className={`${td} num text-right`}>{d.reigns ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
