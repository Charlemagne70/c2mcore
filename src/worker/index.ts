/**
 * Worker de synchronisation (process séparé du site) :
 *   - MightPulse : synchro quotidienne à DAILY_SYNC_HOUR_UTC (rattrapée au
 *     démarrage si celle du jour n'a pas tourné) et KvK toutes les
 *     KVK_SYNC_MINUTES (15 par défaut, compte Mighty), scores KvK toutes les
 *     KVK_SCORES_HOURS (6 par défaut) ;
 *   - Jeabslist : synchro quotidienne juste après (royaumes, alliances,
 *     membres, vainqueurs KvK), puis fiches des joueurs connus seulement par
 *     leur ID, par tranches de 10 min (lots Ultra, puis fiches une à une).
 * Chaque source est facultative : le worker utilise celles qui ont une clé.
 * Lancement : npm run worker  |  une seule fois : npm run worker -- --once daily|kvk|kvk-scores|jeabslist|mp-leads
 */
import { runGiftcodes } from "@/lib/sync/giftcodes";
import "dotenv/config";
import { prisma } from "@/lib/db";
import { getJeabslist, getMightPulse, SYNC } from "@/lib/sync/client";
import { runDaily, runMightPulseLeads } from "@/lib/sync/daily";
import { runJeabslistDaily } from "@/lib/sync/jeabslist";
import { runJeabslistLeads } from "@/lib/sync/jeabslist-players";
import { runJeabslistGear } from "@/lib/sync/jeabslist-gear";
import { runJeabslistIsland } from "@/lib/sync/jeabslist-island";
import { runKvk } from "@/lib/sync/kvk";
import { logged } from "@/lib/sync/run";

const KVK_EVERY_MS = (Number(process.env.KVK_SYNC_MINUTES) || 15) * 60_000;
/** Scores KvK : 1 requête par match, donc bien plus espacés que les affiches. */
const KVK_SCORES_EVERY_MS = (Number(process.env.KVK_SCORES_HOURS) || 6) * 3600_000;

const RETRY_AFTER_ERROR_MS = 30 * 60_000;

async function lastOk(job: string) {
  const r = await prisma.syncRun.findFirst({ where: { job, status: "ok" }, orderBy: { startedAt: "desc" } });
  return r?.startedAt ?? null;
}

/** Vrai si le dernier essai du job a échoué il y a moins de 30 min (évite de vider le quota en boucle). */
async function coolingDown(job: string) {
  const r = await prisma.syncRun.findFirst({ where: { job }, orderBy: { startedAt: "desc" } });
  return r?.status === "error" && Date.now() - r.startedAt.getTime() < RETRY_AFTER_ERROR_MS;
}

function todaysSlot(now = new Date()) {
  const slot = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), SYNC.dailyHourUtc));
  return now >= slot ? slot : new Date(slot.getTime() - 24 * 3600_000);
}

const GIFTCODES_EVERY_MS = (Number(process.env.GIFTCODES_EVERY_HOURS) || 3) * 3600_000;

async function main() {
  const mp = getMightPulse();
  if (mp) mp.interactive = false; // le worker patiente et laisse de la marge au site
  const jl = getJeabslist();
  if (!mp && !jl) {
    console.error("Ni MIGHTPULSE_API_KEY ni JEABSLIST_API_KEY : worker arrêté.");
    process.exit(1);
  }

  const jobs = {
    daily: () => (mp ? logged("daily", () => runDaily(mp), (r) => ({ requests: r.requests, items: r.players + r.rotated + r.leads })) : null),
    "mp-leads": () => (mp ? logged("mp-leads", () => runMightPulseLeads(mp), (r) => ({ requests: r.requests, items: r.players })) : null),
    kvk: () => (mp ? logged("kvk", () => runKvk(mp), (r) => ({ items: r.matches })) : null),
    "kvk-scores": () => (mp ? logged("kvk-scores", () => runKvk(mp, { withScores: true }), (r) => ({ requests: r.scored + 1, items: r.scored })) : null),
    giftcodes: () => logged("giftcodes", () => runGiftcodes(), (r) => ({ requests: 1, items: r.listed })),
    jeabslist: () =>
      jl ? logged("jeabslist", () => runJeabslistDaily(jl), (r) => ({ requests: r.requests, items: r.kingdoms + r.players })) : null,
    "jeabslist-leads": () =>
      jl ? logged("jeabslist-leads", () => runJeabslistLeads(jl), (r) => ({ requests: r.batches + r.singles, items: r.players })) : null,
    "jeabslist-gear": () =>
      jl ? logged("jeabslist-gear", () => runJeabslistGear(jl), (r) => ({ requests: r.players + r.failed, items: r.withGear })) : null,
    "jeabslist-island": () =>
      jl ? logged("jeabslist-island", () => runJeabslistIsland(jl), (r) => ({ requests: r.players + r.failed, items: r.withIsland })) : null,
  };

  const once = process.argv.indexOf("--once");
  if (once !== -1) {
    const job = (process.argv[once + 1] ?? "daily") as keyof typeof jobs;
    if (!(job in jobs)) throw new Error(`Job inconnu : ${job}`);
    if (!(await jobs[job]())) console.error(`Job ${job} : source non configurée.`);
    await prisma.$disconnect();
    return;
  }

  // Tâches restées « en cours » : le worker précédent a été arrêté (redéploiement).
  const stale = await prisma.syncRun.updateMany({
    where: { status: "running", job: { in: Object.keys(jobs) }, startedAt: { lt: new Date() } },
    data: { status: "interrupted", finishedAt: new Date(), message: "Interrompue par un redémarrage du worker" },
  });
  if (stale.count) console.log(`[worker] ${stale.count} tâche(s) interrompue(s) marquée(s)`);

  const run = async (job: keyof typeof jobs) => {
    if (await coolingDown(job)) return;
    try {
      await jobs[job]();
    } catch (e) {
      console.error(`[worker] ${job}`, e); // journalisé dans SyncRun ; nouvel essai dans 30 min
    }
  };

  /** Jour où les fiches en attente ont épuisé le quota (ou la liste) : on reprend le lendemain. */
  let leadsDay = "";
  const runLeads = async () => {
    if (await coolingDown("jeabslist-leads")) return null;
    try {
      return await jobs["jeabslist-leads"]();
    } catch (e) {
      console.error("[worker] jeabslist-leads", e);
      return null;
    }
  };

  /** Jour où l'équipement des héros a atteint son plafond (ou fini le tour). */
  let gearDay = "";
  const runGear = async () => {
    if (await coolingDown("jeabslist-gear")) return null;
    try {
      return await jobs["jeabslist-gear"]();
    } catch (e) {
      console.error("[worker] jeabslist-gear", e);
      return null;
    }
  };
  /** Jour où les îles ont atteint leur plafond (ou fini le tour). */
  let islandDay = "";
  const runIsland = async () => {
    if (await coolingDown("jeabslist-island")) return null;
    try {
      return await jobs["jeabslist-island"]();
    } catch (e) {
      console.error("[worker] jeabslist-island", e);
      return null;
    }
  };
  // Fiches en attente, équipement et îles se relaient par tranches de 10 min.
  let turn = 0;
  /** Jusqu'à cette date (JEABSLIST_LEADS_FIRST_UNTIL, ISO), les fiches passent seules. */
  const leadsFirstUntil = Date.parse(process.env.JEABSLIST_LEADS_FIRST_UNTIL ?? "") || 0;

  /**
   * Fiches en attente avec le quota MightPulse restant, en tâche de fond (ne
   * bloque pas Jeabslist) : vérifié toutes les 30 min une fois la synchro du
   * jour faite. Après MP_LATE_HOUR_UTC, on prend aussi la part de la réserve
   * visiteurs restée inutilisée (le quota repart à minuit UTC).
   */
  const MP_LATE_HOUR = Number(process.env.MP_LATE_HOUR_UTC ?? 22);
  const MP_LATE_RESERVE = Number(process.env.MP_LATE_RESERVE) || 1500;
  let mpLeadsRunning = false;
  let mpLeadsCheckedAt = 0;
  const maybeMpLeads = async (slot: Date) => {
    if (!mp || mpLeadsRunning || Date.now() - mpLeadsCheckedAt < 30 * 60_000) return;
    const daily = await lastOk("daily");
    if (!daily || daily < slot || (await coolingDown("mp-leads"))) return;
    mpLeadsCheckedAt = Date.now();
    const reserve = new Date().getUTCHours() >= MP_LATE_HOUR ? Math.min(MP_LATE_RESERVE, SYNC.onDemandReserve) : SYNC.onDemandReserve;
    const left = (await mp.usage()).data.daily.remaining - reserve;
    if (left < 1000) return;
    mpLeadsRunning = true;
    logged("mp-leads", () => runMightPulseLeads(mp, { reserve }), (r) => ({ requests: r.requests, items: r.players }))
      .catch((e) => console.error("[worker] mp-leads", e))
      .finally(() => {
        mpLeadsRunning = false;
        mpLeadsCheckedAt = 0; // revérifie au prochain tour (quota encore libre ?)
      });
  };

  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const slot = todaysSlot();
      // Codes cadeaux d'abord : une seule requête, et la synchro quotidienne peut durer.
      const codes = await lastOk("giftcodes");
      if (!codes || Date.now() - codes.getTime() >= GIFTCODES_EVERY_MS) await run("giftcodes");
      if (mp) {
        // Affiches KvK d'abord (quelques requêtes) : la synchro quotidienne peut
        // occuper le worker plus d'une heure.
        const scores = await lastOk("kvk-scores");
        const kvk = await lastOk("kvk");
        if (!scores || Date.now() - scores.getTime() >= KVK_SCORES_EVERY_MS) await run("kvk-scores");
        else if (!kvk || Date.now() - kvk.getTime() >= KVK_EVERY_MS) await run("kvk");
        const daily = await lastOk("daily");
        if (!daily || daily < slot) await run("daily");
        await maybeMpLeads(slot);
      }
      // Après MightPulse : les vainqueurs KvK portent sur les affiches à jour.
      if (jl) {
        const last = await lastOk("jeabslist");
        if (!last || last < slot) await run("jeabslist");
        // Puis les fiches des joueurs en attente, tant qu'il reste du quota aujourd'hui.
        else {
          const day = new Date().toISOString().slice(0, 10);
          const open = [
            leadsDay !== day && "leads",
            gearDay !== day && "gear",
            islandDay !== day && "island",
          ].filter(Boolean) as string[];
          const leadsFirst = Date.now() < leadsFirstUntil && open.includes("leads");
          const pick = leadsFirst ? "leads" : open.length ? open[turn++ % open.length] : null;
          if (pick === "leads") {
            const r = await runLeads();
            if (r && (r.quotaReached || (r.batches === 0 && r.singles === 0))) leadsDay = day;
          } else if (pick === "gear") {
            const r = await runGear();
            if (r && (r.quotaReached || r.done)) gearDay = day;
          } else if (pick === "island") {
            const r = await runIsland();
            if (r && (r.quotaReached || r.done)) islandDay = day;
          }
        }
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
