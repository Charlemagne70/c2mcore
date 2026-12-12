import { connection } from "next/server";
import { Card, Empty, PageTitle } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { configFromEnv } from "@/lib/sources/giftcode-api";
import { GIFTCODE_FEED_NAME, GIFTCODE_FEED_URL } from "@/lib/sources/giftcode-feed";
import { GiftBoard } from "./gift-board";
import { RedeemForm } from "./redeem-form";

export const metadata = { title: "Codes cadeaux" };

const OFFICIAL = "https://ks-giftcode.centurygame.com/";

export default async function GiftCodesPage() {
  await connection();
  const now = new Date();
  const [codes, lastSync] = await Promise.all([
    prisma.giftCode.findMany({
      where: { active: true, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.syncRun.findFirst({ where: { job: "giftcodes", status: "ok" }, orderBy: { startedAt: "desc" }, select: { startedAt: true } }),
  ]);
  const canRedeem = configFromEnv() != null;

  return (
    <div className="space-y-6">
      <PageTitle kicker="Récompenses" title="Codes cadeaux">
        Codes actifs vérifiés toutes les 3 h. Coche ceux que tu as récupérés, garde ton Governor ID sous la main et échange en deux clics sur le{" "}
        <a href={OFFICIAL} className="text-gold hover:underline" rel="noopener" target="_blank">site officiel</a>.
      </PageTitle>

      <GiftBoard
        now={now.getTime()}
        codes={codes.map((c) => ({ code: c.code, rewards: c.rewards, expiresAt: c.expiresAt?.toISOString() ?? null, createdAt: c.createdAt.toISOString() }))}
      />
      {codes.length === 0 && <Empty>Aucun code actif connu pour le moment.</Empty>}

      {canRedeem && (
        <Card title="Échange groupé">
          <RedeemForm defaultCode={codes[0]?.code} />
        </Card>
      )}

      <p className="text-xs text-dim">
        Liste reprise de <a href={GIFTCODE_FEED_URL} className="text-ink/80 hover:text-gold" rel="noopener" target="_blank">{GIFTCODE_FEED_NAME}</a>
        {lastSync && <> · vérifiée le {formatDateTime(lastSync.startedAt)}</>}. Certains codes sont limités à une région ou aux nouveaux comptes.
      </p>
    </div>
  );
}
