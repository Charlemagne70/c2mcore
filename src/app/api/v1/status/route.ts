import { dynamicRequest, ok } from "@/lib/api";
import { prisma } from "@/lib/db";
import { getJeabslist, getMightPulse } from "@/lib/sync/client";
import { hoursAgo } from "@/lib/time";

/** État de la base fusionnée et des deux sources (quotas, dernières synchros). */
export async function GET() {
  await dynamicRequest();
  const mp = getMightPulse();
  const jl = getJeabslist();
  const [players, fresh, kingdoms, alliances, leads, runs, mpUsage, jlUsed] = await Promise.all([
    prisma.player.count(),
    prisma.player.count({ where: { refreshedAt: { gt: hoursAgo(24) } } }),
    prisma.kingdom.count(),
    prisma.alliance.count(),
    prisma.playerLead.count(),
    prisma.syncRun.findMany({ orderBy: { startedAt: "desc" }, take: 10, select: { job: true, status: true, startedAt: true, finishedAt: true, requests: true, items: true } }),
    mp ? mp.usage().then((r) => r.data.daily).catch(() => null) : null,
    jl ? jl.usedToday() : null,
  ]);
  return ok({
    counts: { players, freshPlayers24h: fresh, kingdoms, alliances, pendingLeads: leads },
    sources: {
      mightpulse: mp ? { configured: true, daily: mpUsage } : { configured: false },
      jeabslist: jl ? { configured: true, daily: { limit: jl.limits.perDay, used: jlUsed, reserve: jl.limits.reserve } } : { configured: false },
    },
    recentRuns: runs,
  });
}
