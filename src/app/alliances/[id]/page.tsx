import Link from "next/link";
import { getCurrentUser, isPremium } from "@/lib/auth/session";
import { notFound } from "next/navigation";
import { DataTable, type Column } from "@/components/data-table";
import { TimeChart } from "@/components/time-chart";
import { AllianceFlag } from "@/components/icons";
import { Card, Empty, KingdomBadge, PageTitle, StatTile } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatPower } from "@/lib/format";

const ROSTER_COLUMNS: Column[] = [
  { key: "player", label: "Joueur", kind: "player" },
  { key: "castle", label: "Château", kind: "int" },
  { key: "power", label: "Puissance", kind: "power" },
  { key: "kills", label: "Kills", kind: "power" },
  { key: "seen", label: "Vu le", kind: "date", wide: true },
];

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
  const official = [...a.snapshots].reverse().find((sn) => sn.source === "JEABSLIST");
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
        <StatTile label="Membres" value={official?.memberCount || a.members.length} hint={official?.memberCount ? `${a.members.length} avec fiche` : undefined} />
        <StatTile label="Puissance" value={formatPower(official?.power ?? total)} hint={official ? "officielle" : "somme des fiches connues"} />
        <StatTile label="Kills cumulés" value={formatPower(kills)} />
        <StatTile label="Moyenne / membre" value={a.members.length ? formatPower(Number(total) / a.members.length) : "—"} />
      </div>
      <Card title="Puissance de l'alliance">
        <TimeChart label={`Puissance de [${a.tag}]`} series={[{ name: "Puissance", points: a.snapshots.map((s) => [s.capturedAt.getTime(), Number(s.power)]) }]} />
      </Card>
      <Card title="Roster">
        {a.members.length === 0 ? <Empty>Aucun membre connu pour l&apos;instant : les fiches arrivent avec les synchros.</Empty> : (
          <DataTable
            columns={ROSTER_COLUMNS}
            rows={a.members.map((m) => ({
              player: { id: m.id, nickname: m.nickname, avatarUrl: m.avatarUrl },
              castle: m.castleLevel,
              power: m.power != null ? Number(m.power) : null,
              kills: m.kills != null ? Number(m.kills) : null,
              seen: m.lastSeenAt.toISOString(),
            }))}
            initialSort={{ key: "power", desc: true }}
            placeholder="Pseudo ou ID…"
          />
        )}
      </Card>
    </div>
  );
}
