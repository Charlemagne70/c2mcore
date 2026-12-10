/**
 * Worker de synchronisation (process séparé du site) :
 *   - MightPulse : synchro quotidienne à DAILY_SYNC_HOUR_UTC (rattrapée au
 *     démarrage si celle du jour n'a pas tourné) et KvK toutes les
 *     KVK_SYNC_MINUTES (15 par défaut, compte Mighty) ;
 *   - Jeabslist : synchro quotidienne juste après (royaumes, alliances,
 *     membres, vainqueurs KvK).
 * Chaque source est facultative : le worker utilise celles qui ont une clé.
 * Lancement : npm run worker  |  une seule fois : npm run worker -- --once daily|kvk|jeabslist
 */
import "dotenv/config";
import { prisma } from "@/lib/db";
import { getJeabslist, getMightPulse, SYNC } from "@/lib/sync/client";
import { runDaily } from "@/lib/sync/daily";
import { runJeabslistDaily } from "@/lib/sync/jeabslist";
import { runKvk } from "@/lib/sync/kvk";
import { logged } from "@/lib/sync/run";

const KVK_EVERY_MS = (Number(process.env.KVK_SYNC_MINUTES) || 15) * 60_000;

async function lastOk(job: string) {
  const r = await prisma.syncRun.findFirst({ where: { job, status: "ok" }, orderBy: { startedAt: "desc" } });
  return r?.startedAt ?? null;
}

function todaysSlot(now = new Date()) {
  const slot = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), SYNC.dailyHourUtc));
  return now >= slot ? slot : new Date(slot.getTime() - 24 * 3600_000);
}

async function main() {
  const mp = getMightPulse();
  const jl = getJeabslist();
  if (!mp && !jl) {
    console.error("Ni MIGHTPULSE_API_KEY ni JEABSLIST_API_KEY : worker arrêté.");
    process.exit(1);
  }

  const jobs = {
    daily: () => (mp ? logged("daily", () => runDaily(mp), (r) => ({ requests: r.requests, items: r.players + r.rotated + r.leads })) : null),
    kvk: () => (mp ? logged("kvk", () => runKvk(mp), (r) => ({ items: r.matches })) : null),
    jeabslist: () =>
      jl ? logged("jeabslist", () => runJeabslistDaily(jl), (r) => ({ requests: r.requests, items: r.kingdoms + r.players })) : null,
  };

  const once = process.argv.indexOf("--once");
  if (once !== -1) {
    const job = (process.argv[once + 1] ?? "daily") as keyof typeof jobs;
    if (!(job in jobs)) throw new Error(`Job inconnu : ${job}`);
    if (!(await jobs[job]())) console.error(`Job ${job} : source non configurée.`);
    await prisma.$disconnect();
    return;
  }

  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const slot = todaysSlot();
      if (mp) {
        const daily = await lastOk("daily");
        if (!daily || daily < slot) await jobs.daily();
        const kvk = await lastOk("kvk");
        if (!kvk || Date.now() - kvk.getTime() >= KVK_EVERY_MS) await jobs.kvk();
      }
      // Après MightPulse : les vainqueurs KvK portent sur les affiches à jour.
      if (jl) {
        const last = await lastOk("jeabslist");
        if (!last || last < slot) await jobs.jeabslist();
      }
    } catch (e) {
      console.error("[worker]", e);
    } finally {
      busy = false;
    }
  };

  const sources = [mp && "MightPulse", jl && "Jeabslist"].filter(Boolean).join(" + ");
  console.log(`[worker] démarré (${sources}) · synchro quotidienne ${SYNC.dailyHourUtc}h UTC · KvK toutes les ${KVK_EVERY_MS / 60000} min`);
  await tick();
  setInterval(tick, 60_000);
}

main();
