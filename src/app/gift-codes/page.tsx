import { connection } from "next/server";
import { Card, Empty, PageTitle } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { RedeemForm } from "./redeem-form";

export const metadata = { title: "Codes cadeaux" };

export default async function GiftCodesPage() {
  await connection();
  const codes = await prisma.giftCode.findMany({
    where: { active: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return (
    <div>
      <PageTitle kicker="Récompenses" title="Codes cadeaux">
        Récupère un code pour toute ton alliance d&apos;un coup, via le site officiel des codes.
      </PageTitle>
      <div className="grid gap-6 lg:grid-cols-5">
        <Card title="Codes actifs" className="lg:col-span-2">
          {codes.length === 0 ? <Empty>Aucun code actif connu.</Empty> : (
            <ul className="space-y-3">
              {codes.map((c) => (
                <li key={c.code} className="rounded-xl border border-line bg-elev-2/60 p-3">
                  <div className="font-mono text-lg font-semibold text-gold">{c.code}</div>
                  {c.rewards && <div className="text-sm text-dim">{c.rewards}</div>}
                  {c.expiresAt && <div className="text-xs text-dim">Expire le {formatDate(c.expiresAt)}</div>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Échange groupé" className="lg:col-span-3">
          <RedeemForm defaultCode={codes[0]?.code} />
        </Card>
      </div>
    </div>
  );
}
