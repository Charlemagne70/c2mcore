import { connection } from "next/server";
import { Card, Empty, PageTitle, StatTile, td, th, trow } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { jobLabel } from "@/lib/labels";
import { getJeabslist, getMightPulse } from "@/lib/sync/client";
import { hoursAgo } from "@/lib/time";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("État des données") };
}

export default async function StatusPage() {
  await connection();
  const client = getMightPulse();
  const jl = getJeabslist();
  const [runs, players, fresh, usage, jlUsed, leads] = await Promise.all([
    prisma.syncRun.findMany({ orderBy: { startedAt: "desc" }, take: 30 }),
    prisma.player.count(),
    prisma.player.count({ where: { refreshedAt: { gt: hoursAgo(24) } } }),
    client ? client.usage().then((r) => r.data).catch(() => null) : null,
    jl ? jl.usedToday().catch(() => null) : null,
    prisma.playerLead.count(),
  ]);
  const [cov] = await prisma.$queryRaw<{ kingdoms: bigint; with_alliances: bigint; war: bigint; events: bigint; with_alliance: bigint; with_heroes: bigint }[]>`
    SELECT
      (SELECT count(*) FROM "Kingdom") AS kingdoms,
      (SELECT count(DISTINCT a."kingdomId") FROM "Alliance" a WHERE EXISTS (SELECT 1 FROM "AllianceSnapshot" s WHERE s."allianceId" = a.id AND s."capturedAt" > now() - interval '3 days')) AS with_alliances,
      (SELECT count(*) FROM "Kingdom" WHERE "warRecordSyncedAt" IS NOT NULL) AS war,
      (SELECT count(*) FROM "Kingdom" WHERE "eventsSyncedAt" IS NOT NULL) AS events,
      (SELECT count(*) FROM "Player" WHERE "allianceId" IS NOT NULL) AS with_alliance,
      (SELECT count(DISTINCT "playerId") FROM "PlayerHero") AS with_heroes`;
  const K = Number(cov.kingdoms) || 1;
  // Une seule API vue du public : capacité = la plus basse des collectes.
  const caps = [
    usage ? Math.round((usage.daily.remaining / usage.daily.limit) * 100) : null,
    jl && jlUsed != null ? Math.max(0, Math.round((1 - jlUsed / jl.limits.perDay) * 100)) : null,
  ].filter((v): v is number => v != null);
  const capacity = caps.length ? Math.min(...caps) : null;
  const online = caps.length > 0;
  const { t, tag } = await getT();
  const num = (v: number) => v.toLocaleString(tag);
  const coverage = [
    { label: t("Royaumes avec alliances à jour"), n: Number(cov.with_alliances), of: K },
    { label: t("Royaumes avec historique KvK"), n: Number(cov.war), of: K },
    { label: t("Royaumes avec calendrier d'événements"), n: Number(cov.events), of: K },
    { label: t("Gouverneurs rattachés à une alliance"), n: Number(cov.with_alliance), of: players || 1 },
    { label: t("Gouverneurs avec héros"), n: Number(cov.with_heroes), of: players || 1 },
  ];
  return (
    <div className="space-y-6">
      <PageTitle kicker={t("Transparence")} title={t("État des données")}>
        {t("C2MCore API collecte et consolide les gouverneurs, alliances, royaumes et KvK. Synchro complète chaque jour ; une fiche consultée est remise à jour en direct si elle a plus d'1 h.")}
      </PageTitle>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label={t("Joueurs indexés")} value={num(players)} />
        <StatTile label={t("À jour (< 24 h)")} value={num(fresh)} />
        <StatTile label="C2MCore API" value={online ? t("En ligne") : t("Hors ligne")} hint={capacity != null ? t("capacité restante aujourd'hui : {pct} %", { pct: capacity }) : null} />
        <StatTile label={t("En attente")} value={num(leads)} hint={t("gouverneurs à compléter")} />
      </div>
      <Card title={t("Couverture des données")}>
        <ul className="space-y-4">
          {coverage.map((c) => {
            const pct = Math.min(1, c.n / c.of);
            return (
              <li key={c.label}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                  <span>{c.label}</span>
                  <span className="num text-dim"><span className="font-semibold text-ink">{num(c.n)}</span> / {num(c.of)} · {Math.round(pct * 100)} %</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-elev-2" role="img" aria-label={`${c.label} : ${Math.round(pct * 100)} %`}>
                  <div className="h-full rounded-full bg-gradient-to-r from-gold-deep to-gold" style={{ width: `${Math.max(pct * 100, pct > 0 ? 1 : 0)}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-xs text-dim">{t("Chaque jour : toutes les alliances, les historiques KvK de tous les royaumes et les fiches les plus anciennes. Une fiche ouverte est complétée tout de suite.")}</p>
      </Card>

      <Card title={t("Dernières synchros")}>
        {runs.length === 0 ? <Empty>{t("Aucune synchro pour l'instant.")}</Empty> : (
          <div className="-mx-1 overflow-x-auto px-1"><table className="w-full text-sm">
            <thead><tr><th className={th}>{t("Tâche")}</th><th className={`${th} hidden sm:table-cell`}>{t("Source")}</th><th className={th}>{t("Début")}</th><th className={th}>{t("Statut")}</th><th className={`${th} text-right`}>{t("Requêtes")}</th><th className={`${th} text-right`}>{t("Éléments")}</th></tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className={trow}>
                  <td className={td}>{t(jobLabel(r.job))}</td>
                  <td className={`${td} hidden sm:table-cell`}><span className="rounded-md border border-gold/40 bg-gold/10 px-1.5 py-0.5 text-[11px] font-semibold text-gold">{r.job === "giftcodes" ? t("Codes officiels") : "C2MCore API"}</span></td>
                  <td className={`${td} text-dim`}>{formatDateTime(r.startedAt, tag)}</td>
                  <td className={`${td} ${r.status === "ok" ? "text-good" : r.status === "error" ? "text-critical" : "text-dim"}`}>
                    {r.status === "ok" ? "✔ ok" : r.status === "error" ? `✖ ${t("erreur")}` : r.status === "interrupted" ? `⏸ ${t("interrompue")}` : r.status === "partial" ? `◐ ${t("partielle")}` : `… ${t("en cours")}`}
                  </td>
                  <td className={`${td} num text-right`}>{r.requests}</td>
                  <td className={`${td} num text-right`}>{r.items}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Card>
    </div>
  );
}
