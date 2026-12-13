/**
 * Équipement des héros pour tous les joueurs : relecture dans le jeu
 * (get_player_hero_gear, live) du plus puissant au plus petit, puis de nouveau
 * tous les JEABSLIST_GEAR_REFRESH_DAYS jours. Plafond quotidien :
 * JEABSLIST_GEAR_PER_DAY, dans le quota classique (réserve visiteurs intacte).
 */
import { prisma } from "@/lib/db";
import { saveHeroGear, type GovGearMeta } from "@/lib/ingest/ingest";
import { gearObservation, heroObservation, type GearObservation } from "@/lib/ingest/schema";
import { JeabslistError, type JeabslistClient } from "@/lib/sources/jeabslist";
import { jlHeroToObservation, jlLordEquipment } from "@/lib/sources/jeabslist-map";
import type { JlHeroGear } from "@/lib/sources/jeabslist";
import { saveLooks } from "./looks";
import { heroNames } from "./refresh";

/** Équipement du gouverneur d'une réponse get_player_hero_gear, validé. */
function govGearOf(res: JlHeroGear): GearObservation[] {
  return jlLordEquipment(res.extras?.lord_equipment).flatMap((g) => {
    const parsed = gearObservation.safeParse(g);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Origine de cet équipement : profil, ou rapport de combat partagé (avec sa date). */
export function govGearMetaOf(res: JlHeroGear): GovGearMeta {
  if (res.extras?.lord_equipment_source !== "battle_report") return { source: "live" };
  const at = res.extras.lord_equipment_captured_at ? new Date(res.extras.lord_equipment_captured_at) : null;
  return { source: "battle_report", reportAt: at && !Number.isNaN(at.getTime()) ? at : null };
}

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
        await saveHeroGear(id, heroes, new Date(), govGearOf(res), govGearMetaOf(res));
        await saveLooks(id, { troops: res.troops_unlocked, skins: res.extras?.skins, battle: res.battle_record });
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

export type GearStatus = "ok" | "hidden" | "unavailable";

export interface GovGearInfo {
  status: GearStatus;
  pieces: number;
  /** Talismans sertis (emplacements non vides). */
  charms: number;
  /** Relevé dans un rapport de combat partagé (date ISO), le profil étant masqué. */
  reportAt?: string | null;
}

/** L'équipement enregistré est-il affichable ? (profil visible, ou rapport de combat partagé) */
export function govGearShown(p: { govGearHidden: boolean | null; govGearSource: string | null }, pieces: number) {
  return pieces > 0 && (p.govGearHidden !== true || p.govGearSource === "battle_report");
}

/** Héros relus pour une fiche ouverte : pas plus d'une fois par heure et par joueur. */
const lastLive = new Map<string, number>();
const inflightGear = new Map<string, Promise<void>>();

/**
 * État de l'équipement d'une fiche après sa mise à jour en direct. S'il manque
 * (aucun héros équipé), relit les héros dans le jeu (1 appel, ~3 s).
 */
export async function ensureHeroGear(
  client: JeabslistClient | null,
  id: string,
  opts: { force?: boolean } = {},
): Promise<{ status: GearStatus; heroes: number; equipped: number; fetched: boolean; gov: GovGearInfo }> {
  const count = async () => {
    const [heroes, gov, p] = await Promise.all([
      prisma.playerHero.findMany({ where: { playerId: id }, select: { gear: true } }),
      prisma.playerGear.findMany({ where: { playerId: id }, select: { charms: true } }),
      prisma.player.findUnique({ where: { id }, select: { govGearHidden: true, govGearSource: true, govGearReportAt: true, heroGearAt: true, looksAt: true } }),
    ]);
    const equipped = heroes.filter((h) => Array.isArray(h.gear) && h.gear.length > 0).length;
    const charms = gov.reduce((n, g) => n + g.charms.filter((c) => c > 0).length, 0);
    return {
      heroes: heroes.length, equipped, govPieces: gov.length, charms,
      govHidden: p?.govGearHidden ?? null, govSource: p?.govGearSource ?? null, reportAt: p?.govGearReportAt ?? null,
      heroGearAt: p?.heroGearAt ?? null,
      looksAt: p?.looksAt ?? null,
    };
  };
  let c = await count();
  let fetched = false;
  // Relecture forcée (bouton) : au plus toutes les 2 min ; sinon toutes les heures.
  const recent = Date.now() - (lastLive.get(id) ?? 0) < (opts.force ? 2 * 60_000 : 3600_000);
  // Héros sans équipement, ou gouverneur sans équipement connu : une relecture couvre les deux.
  // Profil masqué ou équipement tiré d'un rapport de combat : au plus une relecture par jour
  // (un nouveau rapport partagé peut l'avoir fait apparaître ou changer).
  const dayOld = !c.heroGearAt || Date.now() - c.heroGearAt.getTime() >= 86_400_000;
  const missing =
    c.equipped === 0 ||
    (c.govPieces === 0 && (c.govHidden !== true || dayOld)) ||
    (c.govSource === "battle_report" && dayOld) ||
    // Troupes et apparences jamais relevées pour cette fiche (même réponse que l'équipement).
    c.looksAt === null;
  if ((missing || opts.force) && client && !recent) {
    let job = inflightGear.get(id);
    if (!job) {
      lastLive.set(id, Date.now());
      job = (async () => {
        try {
          const res = await client.heroGear(id, "on-demand");
          const names = await heroNames();
          const heroes = (res.heroes ?? [])
            .filter((h) => Number.isInteger(h?.id) && h.id > 0)
            .flatMap((h) => {
              const parsed = heroObservation.safeParse(jlHeroToObservation(h, names));
              return parsed.success ? [parsed.data] : [];
            });
          await saveHeroGear(id, heroes, new Date(), govGearOf(res), govGearMetaOf(res));
          await saveLooks(id, { troops: res.troops_unlocked, skins: res.extras?.skins, battle: res.battle_record });
        } catch (e) {
          if (!(e instanceof JeabslistError)) console.error("[gear] fiche", id, e);
        }
      })().finally(() => inflightGear.delete(id));
      inflightGear.set(id, job);
    }
    await job;
    fetched = true;
    c = await count();
  }
  const shown = govGearShown({ govGearHidden: c.govHidden, govGearSource: c.govSource }, c.govPieces);
  const gov: GovGearInfo = {
    status: shown ? "ok" : c.govHidden ? "hidden" : "unavailable",
    pieces: shown ? c.govPieces : 0,
    charms: shown ? c.charms : 0,
    reportAt: shown && c.govSource === "battle_report" ? (c.reportAt?.toISOString() ?? null) : null,
  };
  const base = { heroes: c.heroes, equipped: c.equipped, fetched, gov };
  if (c.equipped > 0) return { status: "ok", ...base };
  // Relu sans équipement : le joueur masque son équipe (ou n'a rien équipé).
  const p = await prisma.player.findUnique({ where: { id }, select: { heroGearAt: true } });
  const hidden = !!p?.heroGearAt && Date.now() - p.heroGearAt.getTime() < 14 * 86_400_000;
  return { status: hidden ? "hidden" : "unavailable", ...base };
}
