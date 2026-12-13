import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { Countdown } from "@/components/countdown";
import { getMilestones } from "@/lib/calendar";
import { prisma } from "@/lib/db";
import { getT } from "@/i18n/server";

/** Bandeau fin au-dessus de l'en-tête : prochain rendez-vous (compte à rebours) et dernier code cadeau. */
export async function AnnounceBar() {
  let next: Awaited<ReturnType<typeof getMilestones>>[number] | undefined;
  let code: { code: string; rewards: string | null } | null = null;
  try {
    const now = new Date();
    const [milestones, latest] = await Promise.all([
      getMilestones(now),
      prisma.giftCode.findFirst({
        where: { active: true, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        orderBy: { createdAt: "desc" },
        select: { code: true, rewards: true },
      }),
    ]);
    next = milestones[0];
    code = latest;
  } catch {
    return null; // le bandeau est un plus : jamais bloquant
  }
  if (!next && !code) return null;
  const { t } = await getT();

  return (
    <div className="relative border-b border-line/60 bg-gradient-to-r from-[#0d1730] via-bg to-[#0d1730] text-xs">
      <div className="mx-auto flex h-9 max-w-7xl items-center gap-4 overflow-x-auto whitespace-nowrap px-4">
        {next && (
          <Link href={next.href ?? "/calendar"} className="group flex items-center gap-2 text-dim hover:text-ink">
            <span className="relative flex h-2 w-2" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-gold" />
            </span>
            <span>{t(next.label, next.vars)}</span>
            <span className="font-semibold text-gold"><Countdown to={next.at.toISOString()} compact /></span>
          </Link>
        )}
        {code && (
          <span className="ml-auto flex items-center gap-2 text-dim">
            <span className="hidden sm:inline">{t("Code cadeau")}</span>
            <Link href="/gift-codes" className="num rounded-md border border-gold/40 bg-gold/10 px-2 py-0.5 font-bold tracking-wider text-gold hover:bg-gold/20" title={code.rewards ?? undefined}>
              {code.code}
            </Link>
            <span className="[&>button]:px-2 [&>button]:py-0.5"><CopyButton text={code.code} label={t("Copier")} /></span>
          </span>
        )}
      </div>
    </div>
  );
}
