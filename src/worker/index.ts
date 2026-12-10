/**
 * Worker de synchronisation (process séparé du site) :
 *   - synchro quotidienne à DAILY_SYNC_HOUR_UTC (rattrapée au démarrage si
 *     celle du jour n'a pas tourné) ;
 *   - KvK toutes les KVK_SYNC_MINUTES (15 par défaut, compte Mighty).
 * Lancement : npm run worker  |  une seule fois : npm run worker -- --once daily
 */
import "dotenv/config";
import { prisma } from "@/lib/db";
import { getMightPulse, SYNC } from "@/lib/sync/client";
import { runDaily } from "@/lib/sync/daily";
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
  const client = getMightPulse();
  if (!client) {
    console.error("MIGHTPULSE_API_KEY manquante : worker arrêté.");
    process.exit(1);
  }

  const once = process.argv.indexOf("--once");
  if (once !== -1) {
    const job = process.argv[once + 1] ?? "daily";
    if (job === "daily") await logged("daily", () => runDaily(client), (r) => ({ requests: r.requests, items: r.players + r.rotated }));
    else if (job === "kvk") await logged("kvk", () => runKvk(client), (r) => ({ items: r.matches }));
    await prisma.$disconnect();
    return;
  }

  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const daily = await lastOk("daily");
      if (!daily || daily < todaysSlot()) {
        await logged("daily", () => runDaily(client), (r) => ({ requests: r.requests, items: r.players + r.rotated }));
      }
      const kvk = await lastOk("kvk");
      if (!kvk || Date.now() - kvk.getTime() >= KVK_EVERY_MS) {
        await logged("kvk", () => runKvk(client), (r) => ({ items: r.matches }));
      }
    } catch (e) {
      console.error("[worker]", e);
    } finally {
      busy = false;
    }
  };

  console.log(`[worker] démarré · synchro quotidienne ${SYNC.dailyHourUtc}h UTC · KvK toutes les ${KVK_EVERY_MS / 60000} min`);
  await tick();
  setInterval(tick, 60_000);
}

main();
