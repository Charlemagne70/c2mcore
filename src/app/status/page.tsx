import { connection } from "next/server";
import { Card, Empty, PageTitle, StatTile, td, th, trow } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { getMightPulse } from "@/lib/sync/client";
import { hoursAgo } from "@/lib/time";

export const metadata = { title: "État des données" };

export default async function StatusPage() {
  await connection();
  const client = getMightPulse();
  const [runs, players, fresh, usage] = await Promise.all([
    prisma.syncRun.findMany({ orderBy: { startedAt: "desc" }, take: 30 }),
    prisma.player.count(),
    prisma.player.count({ where: { refreshedAt: { gt: hoursAgo(24) } } }),
    client ? client.usage().then((r) => r.data).catch(() => null) : null,
  ]);
  return (
    <div className="space-y-6">
      <PageTitle kicker="Transparence" title="État des données">
        Les données viennent de l&apos;API MightPulse. Synchro complète chaque jour ; une fiche consultée est remise à jour si elle a plus de 24 h.
      </PageTitle>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Joueurs indexés" value={players.toLocaleString("fr-FR")} />
        <StatTile label="À jour (< 24 h)" value={fresh.toLocaleString("fr-FR")} />
        <StatTile label="Quota restant aujourd'hui" value={usage ? usage.daily.remaining.toLocaleString("fr-FR") : "—"} hint={usage ? `sur ${usage.daily.limit.toLocaleString("fr-FR")}` : client ? "API injoignable" : "clé non configurée"} />
        <StatTile label="Compte" value={usage ? (usage.mighty ? "Mighty" : "Gratuit") : "—"} />
      </div>
      <Card title="Dernières synchros">
        {runs.length === 0 ? <Empty>Aucune synchro pour l&apos;instant.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr><th className={th}>Job</th><th className={th}>Début</th><th className={th}>Statut</th><th className={`${th} text-right`}>Requêtes</th><th className={`${th} text-right`}>Éléments</th></tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id} className={trow}>
                  <td className={td}>{r.job}</td>
                  <td className={`${td} text-dim`}>{formatDateTime(r.startedAt)}</td>
                  <td className={`${td} ${r.status === "ok" ? "text-good" : r.status === "error" ? "text-critical" : "text-dim"}`}>
                    {r.status === "ok" ? "✔ ok" : r.status === "error" ? "✖ erreur" : "… en cours"}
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
