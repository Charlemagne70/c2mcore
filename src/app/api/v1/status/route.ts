import { apiRoute, ok } from "@/lib/api";
import { prisma } from "@/lib/db";
import { jobId } from "@/lib/labels";
import { getJeabslist, getMightPulse } from "@/lib/sync/client";
import { hoursAgo } from "@/lib/time";

/** État de la base C2M Core : volumes, capacité de collecte du jour, dernières synchros. */
export const GET = apiRoute(async () => {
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
  const caps = [
    mpUsage ? Math.round((mpUsage.remaining / mpUsage.limit) * 100) : null,
    jl && jlUsed != null ? Math.max(0, Math.round((1 - jlUsed / jl.limits.perDay) * 100)) : null,
  ].filter((v): v is number => v != null);
  return ok({
    counts: { players, freshPlayers24h: fresh, kingdoms, alliances, pendingLeads: leads },
    // Une seule API vue de l'extérieur : capacité = la plus basse des collectes.
    api: { name: "C2MCore API", online: caps.length > 0, remainingPct: caps.length ? Math.min(...caps) : null },
    recentRuns: runs.map((r) => ({ ...r, job: jobId(r.job) })),
  });
});
