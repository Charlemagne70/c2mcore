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

async function nextLeads(take: number) {
  // Royaumes établis d'abord (petits numéros = plus anciens, joueurs plus suivis).
  return prisma.playerLead.findMany({ orderBy: [{ kingdomId: "asc" }, { id: "asc" }], select: { id: true }, take });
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

export function leadsBudgetPerDay() {
  return Number(process.env.JEABSLIST_LEADS_PER_DAY) || 100_000;
}

export async function runJeabslistLeads(client: JeabslistClient, opts: { maxMs?: number; log?: (m: string) => void } = {}): Promise<LeadsReport> {
  const log = opts.log ?? console.log;
  const deadline = Date.now() + (opts.maxMs ?? 10 * 60_000);
  const r: LeadsReport = { batches: 0, singles: 0, players: 0, missing: 0, ultraExhausted: ultraExhaustedDay === today(), quotaReached: false };
  if (singlesToday.day !== today()) singlesToday = { day: today(), count: 0 };

  // 1. Lots Ultra de 50, plusieurs en parallèle (pistes distinctes)
  let singles = r.ultraExhausted;
  const parallel = leadsParallel();
  while (!singles && Date.now() < deadline) {
    const leads = await nextLeads(50 * parallel);
    if (leads.length === 0) return r;
    const chunks: string[][] = [];
    for (let i = 0; i < leads.length; i += 50) chunks.push(leads.slice(i, i + 50).map((l) => l.id));
    const results = await Promise.allSettled(
      chunks.map(async (ids) => {
        const res = await client.playersBatch(ids, "background");
        let players = 0;
        for (const p of res.players ?? []) if (await ingest(p)) players++;
        // Trouvés ou introuvables : la piste est traitée.
        await prisma.playerLead.deleteMany({ where: { id: { in: ids } } });
        return { players, missing: res.missing?.length ?? 0 };
      }),
    );
    let fatal: unknown = null;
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
        r.ultraExhausted = singles = true;
      } else if (e instanceof JeabslistError && e.code === "tool") {
        // Lot refusé (ID invalide…) : ces pistes passeront une à une.
        log(`[jeabslist] lot refusé : ${e.message.slice(0, 160)}`);
        singles = true;
      } else fatal ??= e;
    }
    if (fatal) throw fatal;
  }

  // 2. Fiches une à une, dans le quota classique
  while (singles && Date.now() < deadline && singlesToday.count < leadsBudgetPerDay()) {
    const leads = await nextLeads(25);
    if (leads.length === 0) break;
    for (const { id } of leads) {
      if (Date.now() >= deadline) break;
      try {
        const p = await client.player(id, "background", { cached: true });
        if (await ingest(p)) r.players++;
        r.singles++;
        singlesToday.count++;
      } catch (e) {
        if (isQuota(e)) {
          r.quotaReached = true;
          return r;
        }
        if (!(e instanceof JeabslistError && (e.code === "not_found" || e.code === "tool"))) throw e;
        r.missing++; // fiche introuvable ou refusée : la piste est abandonnée
      }
      await prisma.playerLead.deleteMany({ where: { id } });
    }
  }
  return r;
}
