import { connection } from "next/server";
import { CopyButton } from "@/components/copy-button";
import { Countdown } from "@/components/countdown";
import { Card, Empty, PageTitle } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/format";
import { configFromEnv } from "@/lib/sources/giftcode-api";
import { GIFTCODE_FEED_NAME, GIFTCODE_FEED_URL } from "@/lib/sources/giftcode-feed";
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
  const week = 7 * 86_400_000;

  return (
    <div className="space-y-6">
      <PageTitle kicker="Récompenses" title="Codes cadeaux">
        Codes actifs mis à jour automatiquement toutes les 3 h. Copie-les, puis échange-les sur le{" "}
        <a href={OFFICIAL} className="text-gold hover:underline" rel="noopener" target="_blank">site officiel</a>.
      </PageTitle>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card title={`Codes actifs (${codes.length})`} className="lg:col-span-3">
          {codes.length === 0 ? <Empty>Aucun code actif connu pour le moment.</Empty> : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {codes.map((c) => {
                const isNew = now.getTime() - c.createdAt.getTime() < 3 * 86_400_000;
                const soon = c.expiresAt && c.expiresAt.getTime() - now.getTime() < week;
                return (
                  <li key={c.code} className="tile flex flex-col gap-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className="break-all font-mono text-base font-bold tracking-wide text-gold-hi">{c.code}</span>
                      {isNew && <span className="shrink-0 rounded-full bg-good/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-good">Nouveau</span>}
                    </div>
                    <p className="flex-1 text-sm text-dim">{c.rewards ?? "Récompenses non précisées"}</p>
                    <div className="flex items-center justify-between gap-2 text-xs text-dim">
                      <span>
                        {c.expiresAt ? (
                          <span className={soon ? "text-critical" : ""}>Expire dans <Countdown to={c.expiresAt.toISOString()} compact /></span>
                        ) : (
                          <>Ajouté le {formatDate(c.createdAt)}</>
                        )}
                      </span>
                      <CopyButton text={c.code} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-4 text-xs text-dim">
            Liste reprise de <a href={GIFTCODE_FEED_URL} className="text-ink/80 hover:text-gold" rel="noopener" target="_blank">{GIFTCODE_FEED_NAME}</a>
            {lastSync && <> · vérifiée le {formatDateTime(lastSync.startedAt)}</>}. Certains codes sont limités à une région ou aux nouveaux comptes.
          </p>
        </Card>

        <Card title="Échange groupé" className="lg:col-span-2">
          {canRedeem ? (
            <RedeemForm defaultCode={codes[0]?.code} />
          ) : (
            <div className="space-y-3 text-sm text-dim">
              <p>L&apos;échange automatique pour toute une alliance arrive bientôt.</p>
              <p>En attendant : copie le code, ouvre le site officiel, entre ton Governor ID puis le code.</p>
              <a href={OFFICIAL} target="_blank" rel="noopener" className="btn-gold inline-block rounded-xl px-5 py-2.5 text-sm">Ouvrir le site officiel ↗</a>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
