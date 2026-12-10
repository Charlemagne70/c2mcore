import Link from "next/link";
import { connection } from "next/server";
import { Card, Empty, KingdomBadge, PageTitle, td, th, trow } from "@/components/ui";
import { formatDateTime, formatPower } from "@/lib/format";
import { getRecentTransfers } from "@/lib/queries";

export const metadata = { title: "Transferts" };

export default async function TransfersPage({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  await connection();
  const { k } = await searchParams;
  const kingdom = k && /^\d+$/.test(k) ? Number(k) : undefined;
  const transfers = await getRecentTransfers(200, kingdom);
  return (
    <div>
      <PageTitle kicker="Mouvements" title={kingdom ? `Transferts du royaume #${kingdom}` : "Transferts récents"}>
        Détectés automatiquement quand un gouverneur change de royaume entre deux relevés.
      </PageTitle>
      <form action="/transfers" className="mb-4 flex gap-2">
        <input name="k" defaultValue={k} placeholder="Filtrer par royaume" aria-label="Filtrer par royaume" className="h-10 w-48 rounded-xl border border-line bg-bg/70 px-3 placeholder:text-dim focus:border-gold focus:outline-none" />
        <button className="h-10 rounded-xl border border-gold px-4 text-gold">Filtrer</button>
      </form>
      <Card>
        {transfers.length === 0 ? <Empty>Aucun transfert détecté.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr><th className={th}>Joueur</th><th className={th}>Départ</th><th className={th}>Arrivée</th><th className={`${th} text-right`}>Puissance</th><th className={`${th} text-right`}>Détecté le</th></tr></thead>
            <tbody>
              {transfers.map((t) => (
                <tr key={t.id} className={trow}>
                  <td className={td}><Link href={`/players/${t.player.id}`} className="hover:text-gold">{t.player.nickname}</Link></td>
                  <td className={td}><KingdomBadge id={t.fromKingdomId} /></td>
                  <td className={td}><KingdomBadge id={t.toKingdomId} /></td>
                  <td className={`${td} num text-right`}>{formatPower(t.powerAtTransfer)}</td>
                  <td className={`${td} text-right text-dim`}>{formatDateTime(t.detectedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
