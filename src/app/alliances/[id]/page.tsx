import Link from "next/link";
import { getCurrentUser, isPremium } from "@/lib/auth/session";
import { notFound } from "next/navigation";
import { DataTable, type Column } from "@/components/data-table";
import { TimeChart } from "@/components/time-chart";
import { AllianceFlag } from "@/components/icons";
import { Card, Empty, KingdomBadge, PageTitle, StatTile } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatPower } from "@/lib/format";
import { getT } from "@/i18n/server";
import { msg } from "@/i18n/translate";

const ROSTER_COLUMNS: Column[] = [
  { key: "player", label: msg("Joueur"), kind: "player" },
  { key: "castle", label: msg("Château"), kind: "int" },
  { key: "power", label: msg("Puissance"), kind: "power" },
  { key: "kills", label: msg("Kills"), kind: "power" },
  { key: "seen", label: msg("Vu le"), kind: "date", wide: true },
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
  const { t } = await getT();

  return (
    <div className="space-y-6">
      <PageTitle kicker={t("Alliance")} title={<span className="flex items-center gap-3"><AllianceFlag src={a.flagUrl} tag={a.tag} size="md" />[{a.tag}] {a.name} <KingdomBadge id={a.kingdomId} /></span>}>
        {premium ? (
          <a href={`/alliances/${a.id}/export`} className="text-gold hover:underline">{t("Exporter le roster (CSV)")}</a>
        ) : (
          <Link href="/account" className="text-dim hover:text-gold">{t("Exporter le roster (CSV)")} · Premium</Link>
        )}
      </PageTitle>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label={t("Membres")} value={official?.memberCount || a.members.length} hint={official?.memberCount ? t("{n} avec fiche", { n: a.members.length }) : undefined} />
        <StatTile label={t("Puissance")} value={formatPower(official?.power ?? total)} hint={official ? t("officielle") : t("somme des fiches connues")} />
        <StatTile label={t("Kills cumulés")} value={formatPower(kills)} />
        <StatTile label={t("Moyenne / membre")} value={a.members.length ? formatPower(Number(total) / a.members.length) : "—"} />
      </div>
      <Card title={t("Puissance de l'alliance")}>
        <TimeChart label={t("Puissance de {name} dans le temps", { name: `[${a.tag}]` })} series={[{ name: t("Puissance"), points: a.snapshots.map((s) => [s.capturedAt.getTime(), Number(s.power)]) }]} />
      </Card>
      <Card title={t("Roster")}>
        {a.members.length === 0 ? <Empty>{t("Aucun membre connu pour l'instant : les fiches arrivent avec les synchros.")}</Empty> : (
          <DataTable
            columns={ROSTER_COLUMNS.map((c) => ({ ...c, label: t(c.label) }))}
            rows={a.members.map((m) => ({
              player: { id: m.id, nickname: m.nickname, avatarUrl: m.avatarUrl },
              castle: m.castleLevel,
              power: m.power != null ? Number(m.power) : null,
              kills: m.kills != null ? Number(m.kills) : null,
              seen: m.lastSeenAt.toISOString(),
            }))}
            initialSort={{ key: "power", desc: true }}
            placeholder={t("Pseudo ou ID…")}
          />
        )}
      </Card>
    </div>
  );
}
