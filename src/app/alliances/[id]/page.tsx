import Link from "next/link";
import { getCurrentUser, isPremium } from "@/lib/auth/session";
import { notFound } from "next/navigation";
import { PowerChart } from "@/components/charts";
import { AllianceFlag } from "@/components/icons";
import { Card, Empty, KingdomBadge, PageTitle, PlayerCell, StatTile, td, th, trow } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatDateTime, formatPower } from "@/lib/format";

export default async function AlliancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await prisma.alliance.findUnique({
    where: { id },
    include: {
      members: { orderBy: { power: { sort: "desc", nulls: "last" } } },
      snapshots: { orderBy: { capturedAt: "asc" } },
    },
  });
  if (!a) notFound();
  const premium = isPremium(await getCurrentUser());
  const total = a.members.reduce((s, m) => s + (m.power ?? 0n), 0n);
  const kills = a.members.reduce((s, m) => s + (m.kills ?? 0n), 0n);

  return (
    <div className="space-y-6">
      <PageTitle kicker="Alliance" title={<span className="flex items-center gap-3"><AllianceFlag src={a.flagUrl} tag={a.tag} size="md" />[{a.tag}] {a.name} <KingdomBadge id={a.kingdomId} /></span>}>
        {premium ? (
          <a href={`/alliances/${a.id}/export`} className="text-gold hover:underline">Exporter le roster (CSV)</a>
        ) : (
          <Link href="/account" className="text-dim hover:text-gold">Exporter le roster (CSV) · Premium</Link>
        )}
      </PageTitle>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Membres" value={a.members.length} />
        <StatTile label="Puissance cumulée" value={formatPower(total)} />
        <StatTile label="Kills cumulés" value={formatPower(kills)} />
        <StatTile label="Moyenne / membre" value={a.members.length ? formatPower(Number(total) / a.members.length) : "—"} />
      </div>
      <Card title="Puissance de l'alliance">
        <PowerChart label={`Puissance de [${a.tag}]`} points={a.snapshots.map((s) => ({ t: s.capturedAt, v: Number(s.power) }))} />
      </Card>
      <Card title="Roster">
        {a.members.length === 0 ? <Empty>Aucun membre connu.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr><th className={th}>#</th><th className={th}>Joueur</th><th className={th}>Château</th><th className={`${th} text-right`}>Puissance</th><th className={`${th} text-right`}>Kills</th><th className={`${th} hidden text-right md:table-cell`}>Vu le</th></tr></thead>
            <tbody>
              {a.members.map((m, i) => (
                <tr key={m.id} className={trow}>
                  <td className={`${td} num text-dim`}>{i + 1}</td>
                  <td className={td}><PlayerCell p={m} /></td>
                  <td className={`${td} num`}>{m.castleLevel ?? "—"}</td>
                  <td className={`${td} num text-right`}>{formatPower(m.power)}</td>
                  <td className={`${td} num text-right`}>{formatPower(m.kills)}</td>
                  <td className={`${td} hidden text-right text-dim md:table-cell`}>{formatDateTime(m.lastSeenAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
