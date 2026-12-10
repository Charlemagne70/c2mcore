import Link from "next/link";
import { notFound } from "next/navigation";
import { TimeChart } from "@/components/time-chart";
import { Avatar, ItemIcon } from "@/components/icons";
import { AllianceTag, Card, Empty, KingdomBadge, PageTitle, StatTile, td, th, trow } from "@/components/ui";
import { formatDate, formatDateTime, formatDelta, formatPower } from "@/lib/format";
import { POWER_BREAKDOWN, SOURCE_LABELS, TIER_COLORS, gearLabel } from "@/lib/labels";
import { getPlayerFull } from "@/lib/queries";
import { within } from "@/lib/sync/budget";
import { ensureFreshPlayer, type RefreshOutcome } from "@/lib/sync/refresh";

const DAY = 24 * 3600 * 1000;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getPlayerFull(id);
  return { title: p ? `${p.nickname} (#${p.kingdomId})` : "Joueur introuvable" };
}

const REFRESH_NOTE: Partial<Record<RefreshOutcome, string>> = {
  refreshed: "Fiche mise à jour à l'instant.",
  pending: "Mise à jour en cours chez la source : recharge la page dans une minute.",
  no_budget: "Quota de mise à jour du jour atteint : données de la dernière synchro.",
  error: "La source n'a pas répondu : données de la dernière synchro.",
};

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Politique de fraîcheur : 24 h, sauf quand quelqu'un ouvre la fiche.
  const outcome = await within(ensureFreshPlayer(id), 10_000, "pending" as RefreshOutcome);
  const p = await getPlayerFull(id);
  if (!p) notFound();

  const withPower = p.snapshots.filter((s) => s.power != null);
  const latest = p.snapshots.at(-1);
  const now = latest?.capturedAt.getTime() ?? 0;
  const weekAgo = [...withPower].reverse().find((s) => s.capturedAt.getTime() <= now - 7 * DAY);
  const delta7d = latest?.power != null && weekAgo?.power != null ? Number(latest.power - weekAgo.power) : null;
  const detailed = [...p.snapshots].reverse().find((s) => s.troopPower != null || s.heroPower != null);

  return (
    <div className="space-y-6">
      <PageTitle
        kicker={`Gouverneur · ID ${p.id}`}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <Avatar src={p.avatarUrl} name={p.nickname} size="lg" ring />
            {p.alliance && <AllianceTag id={p.alliance.id} tag={p.alliance.tag} flagUrl={p.alliance.flagUrl} flag />}
            {p.nickname}
            <KingdomBadge id={p.kingdomId} />
          </span>
        }
      >
        Données du {formatDateTime(p.lastSeenAt)}
        {latest && <> · source : {SOURCE_LABELS[latest.source]}</>}
        {" · "}
        <Link href={`/compare?a=${p.id}`} className="text-gold hover:underline">Comparer avec…</Link>
      </PageTitle>

      {REFRESH_NOTE[outcome] && <p className="-mt-3 text-sm text-dim">{REFRESH_NOTE[outcome]}</p>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Puissance" value={formatPower(p.power)} hint={delta7d != null ? `${formatDelta(delta7d)} sur 7 j` : undefined} />
        <StatTile label="Kills" value={formatPower(p.kills)} />
        <StatTile label="Château" value={p.castleLevel ?? "—"} />
        <StatTile label="Transferts" value={p.transfers.length} />
      </div>

      <Card title="Évolution de la puissance">
        <TimeChart
          label={`Puissance de ${p.nickname} dans le temps`}
          series={[{ name: "Puissance", points: withPower.map((s) => [s.capturedAt.getTime(), Number(s.power)]) }]}
        />
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Répartition de la puissance">
          {!detailed ? (
            <Empty>Pas de détail de puissance pour ce joueur.</Empty>
          ) : (
            <table className="w-full text-sm">
              <tbody>
                {POWER_BREAKDOWN.map(([key, label]) => {
                  const v = detailed[key];
                  const share = v != null && detailed.power ? Number(v) / Number(detailed.power) : null;
                  return (
                    <tr key={key} className={trow}>
                      <td className={td}>{label}</td>
                      <td className={`${td} w-1/2`}>
                        {share != null && (
                          <div className="h-1.5 rounded-full bg-line">
                            <div className="h-1.5 rounded-full bg-series-a" style={{ width: `${Math.min(100, share * 100)}%` }} />
                          </div>
                        )}
                      </td>
                      <td className={`${td} num text-right`}>{formatPower(v)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Équipement du gouverneur">
          {p.gear.length === 0 ? (
            <Empty>Équipement non renseigné.</Empty>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {p.gear.map((g) => (
                <div key={g.slot} className="flex items-center gap-3 rounded-xl border border-line bg-elev-2/70 p-3">
                  <ItemIcon src={g.iconUrl} label={gearLabel(g.slot, g.name)} rarity={g.tier} />
                  <div className="min-w-0">
                    <div className="truncate text-xs uppercase tracking-wider text-dim">{gearLabel(g.slot, g.name)}</div>
                    <div className={`font-semibold capitalize ${TIER_COLORS[g.tier] ?? ""}`}>{g.tier}</div>
                    <div className="num text-sm text-dim">Niv. {g.level} · {"★".repeat(Math.min(g.stars, 10)) || "—"}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card title="Héros (équipe de défense)">
        {p.heroes.length === 0 ? (
          <Empty>Héros non renseignés.</Empty>
        ) : (
          <table className="w-full text-sm">
            <thead><tr><th className={th}>Héros</th><th className={th}>Rareté</th><th className={th}>Niveau</th><th className={th}>Étoiles</th><th className={`${th} text-right`}>Puissance</th></tr></thead>
            <tbody>
              {p.heroes.map((h) => (
                <tr key={h.heroId} className={trow}>
                  <td className={td}><span className="flex items-center gap-3"><ItemIcon src={h.hero.iconUrl} label={h.hero.name} rarity={h.hero.rarity} size="sm" /><span className="font-medium">{h.hero.name}</span></span></td>
                  <td className={`${td} capitalize ${TIER_COLORS[h.hero.rarity] ?? "text-dim"}`}>{h.hero.rarity}</td>
                  <td className={`${td} num`}>{h.level}</td>
                  <td className={`${td} text-gold`}>{"★".repeat(Math.min(h.stars, 10)) || "—"}</td>
                  <td className={`${td} num text-right`}>{formatPower(h.power)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Historique des transferts">
          {p.transfers.length === 0 ? <Empty>Aucun transfert détecté.</Empty> : (
            <ul className="space-y-2 text-sm">
              {p.transfers.map((t) => (
                <li key={t.id} className="flex items-center justify-between">
                  <span className="flex items-center gap-1"><KingdomBadge id={t.fromKingdomId} /><span className="text-dim">→</span><KingdomBadge id={t.toKingdomId} /></span>
                  <span className="num text-dim">{formatPower(t.powerAtTransfer)}</span>
                  <span className="text-dim">{formatDate(t.detectedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Anciens pseudos">
          {p.nameHistory.length === 0 ? <Empty>Aucun changement de pseudo.</Empty> : (
            <ul className="space-y-2 text-sm">
              {p.nameHistory.map((n) => (
                <li key={n.id} className="flex justify-between"><span>{n.oldName} <span className="text-dim">→</span> {n.newName}</span><span className="text-dim">{formatDate(n.detectedAt)}</span></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
