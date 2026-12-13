/**
 * Équipement des héros pour tous les joueurs : relecture dans le jeu
 * (get_player_hero_gear, live) du plus puissant au plus petit, puis de nouveau
 * tous les JEABSLIST_GEAR_REFRESH_DAYS jours. Plafond quotidien :
 * JEABSLIST_GEAR_PER_DAY, dans le quota classique (réserve visiteurs intacte).
 */
import { prisma } from "@/lib/db";
import { saveHeroGear } from "@/lib/ingest/ingest";
import { heroObservation } from "@/lib/ingest/schema";
import { JeabslistError, type JeabslistClient } from "@/lib/sources/jeabslist";
import { jlHeroToObservation } from "@/lib/sources/jeabslist-map";
import { heroNames } from "./refresh";

export interface GearReport {
  players: number;
  withGear: number;
  hidden: number;
  failed: number;
  quotaReached: boolean;
  done: boolean;
}

const CONCURRENCY = 4;
let today = { day: "", count: 0 };
const utcDay = () => new Date().toISOString().slice(0, 10);

export const gearBudgetPerDay = () => Number(process.env.JEABSLIST_GEAR_PER_DAY) || 40_000;
const refreshDays = () => Number(process.env.JEABSLIST_GEAR_REFRESH_DAYS) || 14;

async function nextPlayers(take: number, exclude: Set<string>) {
  const cutoff = new Date(Date.now() - refreshDays() * 86_400_000);
  const rows = await prisma.player.findMany({
    where: { power: { not: null }, OR: [{ heroGearAt: null }, { heroGearAt: { lt: cutoff } }] },
    orderBy: { power: "desc" },
    select: { id: true },
    take: take + exclude.size,
  });
  return rows.map((r) => r.id).filter((id) => !exclude.has(id)).slice(0, take);
}

export async function runJeabslistGear(client: JeabslistClient, opts: { maxMs?: number; log?: (m: string) => void } = {}): Promise<GearReport> {
  const log = opts.log ?? console.log;
  const deadline = Date.now() + (opts.maxMs ?? 10 * 60_000);
  if (today.day !== utcDay()) today = { day: utcDay(), count: 0 };
  const r: GearReport = { players: 0, withGear: 0, hidden: 0, failed: 0, quotaReached: false, done: false };
  const names = await heroNames();
  const inflight = new Set<string>();
  let queue: string[] = [];
  let stop = false;
  let consecutiveErrors = 0;

  // Une seule relecture de la file à la fois, partagée par les workers.
  let refill: Promise<void> | null = null;
  const take = async (): Promise<string | null> => {
    while (!queue.length) {
      if (r.done) return null;
      refill ??= nextPlayers(100, inflight).then((ids) => {
        queue = ids;
        if (!ids.length) r.done = true;
        refill = null;
      });
      await refill;
    }
    return queue.shift() ?? null;
  };

  const worker = async () => {
    while (!stop && Date.now() < deadline && today.count < gearBudgetPerDay()) {
      const id = await take();
      if (!id) return;
      inflight.add(id);
      today.count++;
      try {
        const res = await client.heroGear(id, "background");
        const heroes = (res.heroes ?? [])
          .filter((h) => Number.isInteger(h?.id) && h.id > 0)
          .flatMap((h) => {
            const parsed = heroObservation.safeParse(jlHeroToObservation(h, names));
            return parsed.success ? [parsed.data] : [];
          });
        await saveHeroGear(id, heroes);
        r.players++;
        if (heroes.some((h) => h.gear?.length)) r.withGear++;
        else r.hidden++;
        consecutiveErrors = 0;
      } catch (e) {
        if (e instanceof JeabslistError && e.code === "quota") {
          r.quotaReached = stop = true;
          return;
        }
        r.failed++;
        // Profil introuvable ou refusé : on le marque pour passer au suivant.
        if (e instanceof JeabslistError && (e.code === "not_found" || e.code === "tool")) await saveHeroGear(id, []);
        else if (++consecutiveErrors >= 20) {
          log(`[gear] trop d'erreurs d'affilée, pause : ${(e as Error).message.slice(0, 160)}`);
          stop = true;
          return;
        }
      } finally {
        inflight.delete(id);
      }
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  if (today.count >= gearBudgetPerDay()) r.quotaReached = true;
  return r;
}
