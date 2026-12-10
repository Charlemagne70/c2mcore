import { connection } from "next/server";
import { DataTable, type Column } from "@/components/data-table";
import { Card, Empty, KingdomBadge, PageTitle } from "@/components/ui";
import { formatPower } from "@/lib/format";
import { getRecentTransfers, getTransferFlows } from "@/lib/queries";

export const metadata = { title: "Transferts" };

const COLUMNS: Column[] = [
  { key: "player", label: "Joueur", kind: "player" },
  { key: "from", label: "Départ", kind: "kingdom" },
  { key: "to", label: "Arrivée", kind: "kingdom" },
  { key: "power", label: "Puissance", kind: "power" },
  { key: "date", label: "Détecté le", kind: "date", wide: true },
];

function FlowList({ items, sign }: { items: { kingdomId: number; incoming: number; outgoing: number; netPower: number }[]; sign: 1 | -1 }) {
  if (items.length === 0) return <p className="text-sm text-dim">Rien sur la période.</p>;
  const max = Math.max(...items.map((f) => Math.abs(f.netPower)), 1);
  return (
    <ul className="space-y-2 text-sm">
      {items.map((f) => (
        <li key={f.kingdomId} className="grid grid-cols-[4rem_1fr_5rem] items-center gap-3">
          <KingdomBadge id={f.kingdomId} />
          <span className="h-2 overflow-hidden rounded-full bg-elev-2">
            <span className={`block h-full rounded-full ${sign > 0 ? "bg-good" : "bg-critical"}`} style={{ width: `${(Math.abs(f.netPower) / max) * 100}%` }} />
          </span>
          <span className="num text-right" title={`${f.incoming} entrées · ${f.outgoing} sorties`}>
            <span className={sign > 0 ? "text-good" : "text-critical"}>{sign > 0 ? "+" : "−"}{formatPower(Math.abs(f.netPower))}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function TransfersPage({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  await connection();
  const { k } = await searchParams;
  const kingdom = k && /^\d+$/.test(k) ? Number(k) : undefined;
  const [transfers, flows] = await Promise.all([getRecentTransfers(1000, kingdom), getTransferFlows(30, 8)]);
  return (
    <div className="space-y-6">
      <PageTitle kicker="Mouvements" title={kingdom ? `Transferts du royaume #${kingdom}` : "Transferts"}>
        Détectés automatiquement quand un gouverneur change de royaume entre deux relevés.
      </PageTitle>

      {!kingdom && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card title="Ils se renforcent · 30 j"><FlowList items={flows.gainers} sign={1} /></Card>
          <Card title="Ils se vident · 30 j"><FlowList items={flows.losers} sign={-1} /></Card>
        </div>
      )}

      <Card title={`Derniers transferts (${transfers.length})`}>
        {transfers.length === 0 ? <Empty>Aucun transfert détecté.</Empty> : (
          <DataTable
            columns={COLUMNS}
            rows={transfers.map((t) => ({
              player: { id: t.player.id, nickname: t.player.nickname, avatarUrl: t.player.avatarUrl },
              from: t.fromKingdomId,
              to: t.toKingdomId,
              power: t.powerAtTransfer != null ? Number(t.powerAtTransfer) : null,
              date: t.detectedAt.toISOString(),
            }))}
            initialSort={{ key: "date", desc: true }}
            pageSize={50}
            facet={{ key: "to", label: "Arrivée" }}
            placeholder="Pseudo, ID ou royaume…"
            rank={false}
          />
        )}
      </Card>
    </div>
  );
}
