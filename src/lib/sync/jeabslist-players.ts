/**
 * Fiches des joueurs connus seulement par leur Governor ID (PlayerLead),
 * remplies grâce à la clé Jeabslist Ultra :
 *   1. players_batch : 50 joueurs par appel, quota Ultra à part (1 000 / jour) ;
 *   2. ensuite get_player en lecture stockée (1 appel par joueur), dans le
 *      quota classique, jusqu'à JEABSLIST_LEADS_PER_DAY.
 * Le travail se fait par tranches courtes pour laisser passer les autres
 * tâches du worker (affiches KvK, codes cadeaux).
 * MightPulse consomme les pistes les plus anciennes ; ici on part des royaumes
 * les plus anciens (petits numéros), dont les joueurs sont les plus consultés.
 */
import { prisma } from "@/lib/db";
import { ingestPlayer } from "@/lib/ingest/ingest";
import { playerObservation } from "@/lib/ingest/schema";
import { JeabslistError, type JeabslistClient, type JlPlayer } from "@/lib/sources/jeabslist";
import { jlPlayerToObservation } from "@/lib/sources/jeabslist-map";

export interface LeadsReport {
  batches: number;
  singles: number;
  players: number;
  missing: number;
  ultraExhausted: boolean;
  quotaReached: boolean;
}

/** Jour (UTC) où le quota Ultra a été épuisé : inutile de réessayer avant demain. */
let ultraExhaustedDay: string | null = null;
let singlesToday = { day: "", count: 0 };
const today = () => new Date().toISOString().slice(0, 10);
const isQuota = (e: unknown) =>
  e instanceof JeabslistError && (e.code === "quota" || (e.code === "tool" && /quota|limit|exceed|exhaust|ultra/i.test(e.message)));

/**
 * Réserve des pistes pour ce processus, sans jamais donner deux fois la même :
 * royaumes établis d'abord (petits numéros = plus anciens, joueurs plus suivis).
 * MightPulse part de l'autre bout (grands numéros).
 */
function leadPicker() {
  const claimed = new Set<string>();
  let lock: Promise<unknown> = Promise.resolve();
  const claim = (take: number): Promise<string[]> => {
    const job = lock.then(async () => {
      const rows = await prisma.playerLead.findMany({ orderBy: [{ kingdomId: "asc" }, { id: "asc" }], select: { id: true }, take: take + claimed.size });
      const ids = rows.map((r) => r.id).filter((id) => !claimed.has(id)).slice(0, take);
      for (const id of ids) claimed.add(id);
      return ids;
    });
    lock = job.catch(() => undefined);
    return job;
  };
  const release = (ids: string[]) => { for (const id of ids) claimed.delete(id); };
  return { claim, release };
}

async function ingest(p: JlPlayer): Promise<boolean> {
  const parsed = playerObservation.safeParse(jlPlayerToObservation(p));
  if (!parsed.success) return false;
  await ingestPlayer(parsed.data, "JEABSLIST");
  return true;
}

/**
 * Lots Ultra lancés en même temps. Jeabslist sert ~11 lots / min quel que soit
 * le parallélisme (mesuré le 2026-12-13) : 1 par défaut, sans risque de
 * refus « trop rapide » répétés pris pour un quota épuisé.
 */
export function leadsParallel() {
  return Math.min(8, Math.max(1, Number(process.env.JEABSLIST_LEADS_PARALLEL) || 1));
}

/** Fiches une à une par jour (quota classique), à côté des lots Ultra. */
export function leadsBudgetPerDay() {
  return Number(process.env.JEABSLIST_LEADS_PER_DAY) || 60_000;
}

/**
 * Flux de fiches une à une à côté des lots. 0 par défaut : lots et fiches
 * partagent la cadence minute de Jeabslist, en ajouter provoque des refus
 * « trop rapide » sans gagner de joueurs (mesuré le 2026-12-13).
 */
export function leadsSingleWorkers() {
  return Math.min(8, Math.max(0, Number(process.env.JEABSLIST_LEADS_SINGLE_WORKERS ?? 0)));
}

/**
 * Une tranche : un flux de lots Ultra (plafonnés par Jeabslist à ~11 / min) et,
 * en même temps, quelques flux de fiches une à une dans le quota classique.
 * Les deux puisent des pistes distinctes.
 */
export async function runJeabslistLeads(client: JeabslistClient, opts: { maxMs?: number; log?: (m: string) => void } = {}): Promise<LeadsReport> {
  const log = opts.log ?? console.log;
  const deadline = Date.now() + (opts.maxMs ?? 10 * 60_000);
  const r: LeadsReport = { batches: 0, singles: 0, players: 0, missing: 0, ultraExhausted: ultraExhaustedDay === today(), quotaReached: false };
  if (singlesToday.day !== today()) singlesToday = { day: today(), count: 0 };
  const { claim, release } = leadPicker();
  let empty = false;
  let singlesQuota = false;
  let fatal: unknown = null;

  const batchStream = async () => {
    const parallel = leadsParallel();
    while (!r.ultraExhausted && !empty && !fatal && Date.now() < deadline) {
      const chunks: string[][] = [];
      for (let k = 0; k < parallel; k++) {
        const ids = await claim(50);
        if (ids.length) chunks.push(ids);
      }
      if (!chunks.length) { empty = true; return; }
      const results = await Promise.allSettled(
        chunks.map(async (ids) => {
          try {
            const res = await client.playersBatch(ids, "background");
            let players = 0;
            for (const p of res.players ?? []) if (await ingest(p)) players++;
            // Trouvés ou introuvables : la piste est traitée.
            await prisma.playerLead.deleteMany({ where: { id: { in: ids } } });
            return { players, missing: res.missing?.length ?? 0 };
          } finally {
            release(ids);
          }
        }),
      );
      for (const res of results) {
        if (res.status === "fulfilled") {
          r.players += res.value.players;
          r.missing += res.value.missing;
          r.batches++;
          continue;
        }
        const e = res.reason;
        if (isQuota(e)) {
          if (!r.ultraExhausted) log(`[jeabslist] lots Ultra épuisés pour aujourd'hui (${r.batches} lots cette tranche)`);
          ultraExhaustedDay = today();
          r.ultraExhausted = true;
        } else if (e instanceof JeabslistError && e.code === "rate") {
          // Trop rapide malgré les essais : on rend la main, la tranche suivante reprend.
          log("[jeabslist] trop de requêtes à la minute, fin de tranche");
          return;
        } else if (e instanceof JeabslistError && e.code === "tool") {
          // Lot refusé (ID invalide…) : ces pistes passeront par les fiches une à une.
          log(`[jeabslist] lot refusé : ${e.message.slice(0, 160)}`);
          return;
        } else fatal ??= e;
      }
    }
  };

  const singleStream = async () => {
    while (!singlesQuota && !empty && !fatal && Date.now() < deadline && singlesToday.count < leadsBudgetPerDay()) {
      const [id] = await claim(1);
      if (!id) { empty = true; return; }
      try {
        singlesToday.count++;
        const p = await client.player(id, "background", { cached: true });
        if (await ingest(p)) r.players++;
        r.singles++;
      } catch (e) {
        if (isQuota(e)) { singlesQuota = true; return; }
        if (e instanceof JeabslistError && e.code === "rate") return; // passager : fin de flux pour cette tranche
        if (!(e instanceof JeabslistError && (e.code === "not_found" || e.code === "tool"))) { fatal ??= e; return; }
        r.missing++; // fiche introuvable ou refusée : la piste est abandonnée
      } finally {
        release([id]);
      }
      await prisma.playerLead.deleteMany({ where: { id } });
    }
  };

  // Lots épuisés : plus de flux une à une pour compenser.
  const singles = r.ultraExhausted ? Math.max(4, leadsSingleWorkers()) : leadsSingleWorkers();
  await Promise.all([batchStream(), ...Array.from({ length: singles }, singleStream)]);
  if (fatal) throw fatal;
  // Plus rien à faire aujourd'hui : lots épuisés et quota (ou plafond) des fiches une à une atteint.
  r.quotaReached = r.ultraExhausted && (singlesQuota || singlesToday.count >= leadsBudgetPerDay());
  return r;
}
