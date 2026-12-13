import { connection } from "next/server";
import { Card, Empty, PageTitle, StatTile, td, th, trow } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { jobLabel } from "@/lib/labels";
import { getJeabslist, getMightPulse } from "@/lib/sync/client";
import { hoursAgo } from "@/lib/time";

export const metadata = { title: "État des données" };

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
  const coverage = [
    { label: "Royaumes avec alliances à jour", n: Number(cov.with_alliances), of: K },
    { label: "Royaumes avec historique KvK", n: Number(cov.war), of: K },
    { label: "Royaumes avec calendrier d'événements", n: Number(cov.events), of: K },
    { label: "Gouverneurs rattachés à une alliance", n: Number(cov.with_alliance), of: players || 1 },
    { label: "Gouverneurs avec héros", n: Number(cov.with_heroes), of: players || 1 },
  ];
  return (
    <div className="space-y-6">
      <PageTitle kicker="Transparence" title="État des données">
        C2MCore API collecte et consolide les gouverneurs, alliances, royaumes et KvK. Synchro complète chaque jour ; une fiche consultée est remise à jour en direct si elle a plus d&apos;1 h.
      </PageTitle>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Joueurs indexés" value={players.toLocaleString("fr-FR")} />
        <StatTile label="À jour (< 24 h)" value={fresh.toLocaleString("fr-FR")} />
        <StatTile label="C2MCore API" value={online ? "En ligne" : "Hors ligne"} hint={capacity != null ? `capacité restante aujourd'hui : ${capacity} %` : null} />
        <StatTile label="En attente" value={leads.toLocaleString("fr-FR")} hint="gouverneurs à compléter" />
      </div>
      <Card title="Couverture des données">
        <ul className="space-y-4">
          {coverage.map((c) => {
            const pct = Math.min(1, c.n / c.of);
            return (
              <li key={c.label}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                  <span>{c.label}</span>
                  <span className="num text-dim"><span className="font-semibold text-ink">{c.n.toLocaleString("fr-FR")}</span> / {c.of.toLocaleString("fr-FR")} · {Math.round(pct * 100)} %</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-elev-2" role="img" aria-label={`${c.label} : ${Math.round(pct * 100)} %`}>
                  <div className="h-full rounded-full bg-gradient-to-r from-gold-deep to-gold" style={{ width: `${Math.max(pct * 100, pct > 0 ? 1 : 0)}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-xs text-dim">Chaque jour : toutes les alliances, les historiques KvK de tous les royaumes et les fiches les plus anciennes. Une fiche ouverte est complétée tout de suite.</p>
      </Card>

      <Card title="Dernières synchros">
        {runs.length === 0 ? <Empty>Aucune synchro pour l&apos;instant.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr><th className={th}>Tâche</th><th className={`${th} hidden sm:table-cell`}>Source</th><th className={th}>Début</th><th className={th}>Statut</th><th className={`${th} text-right`}>Requêtes</th><th className={`${th} text-right`}>Éléments</th></tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className={trow}>
                  <td className={td}>{jobLabel(r.job)}</td>
                  <td className={`${td} hidden sm:table-cell`}><span className="rounded-md border border-gold/40 bg-gold/10 px-1.5 py-0.5 text-[11px] font-semibold text-gold">{r.job === "giftcodes" ? "Codes officiels" : "C2MCore API"}</span></td>
                  <td className={`${td} text-dim`}>{formatDateTime(r.startedAt)}</td>
                  <td className={`${td} ${r.status === "ok" ? "text-good" : r.status === "error" ? "text-critical" : "text-dim"}`}>
                    {r.status === "ok" ? "✔ ok" : r.status === "error" ? "✖ erreur" : r.status === "interrupted" ? "⏸ interrompue" : r.status === "partial" ? "◐ partielle" : "… en cours"}
                  </td>
                  <td className={`${td} num text-right`}>{r.requests}</td>
                  <td className={`${td} num text-right`}>{r.items}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
