import { prisma } from "@/lib/db";
import { ingestPlayer } from "@/lib/ingest/ingest";
import { playerObservation } from "@/lib/ingest/schema";
import { JeabslistError } from "@/lib/sources/jeabslist";
import { saveLooks } from "./looks";
import { heroGameId, jlPlayerToObservation, type HeroNames } from "@/lib/sources/jeabslist-map";
import { envelopeToObservation } from "@/lib/sources/mightpulse-map";
import { MightPulseError } from "@/lib/sources/mightpulse";
import { getJeabslist, getMightPulse, SYNC } from "./client";

export type RefreshOutcome =
  | "fresh" // déjà à jour, rien fait
  | "refreshed" // mis à jour pendant l'appel
  | "pending" // MightPulse met à jour en arrière-plan
  | "not_found"
  | "no_budget"
  | "disabled" // pas de clé configurée
  | "error";

// Évite deux rafraîchissements simultanés du même joueur (deux visiteurs).
const inflight = new Map<string, Promise<RefreshOutcome>>();
// Fiches sans héros déjà retentées : pas plus d'une tentative toutes les 6 h
// (certains joueurs masquent leurs héros, inutile de payer à chaque visite).
const detailTried = new Map<string, number>();
const DETAIL_RETRY_MS = 6 * 3600_000;

/**
 * Politique « 24 h sauf consultation » : appelé à l'ouverture d'une fiche ou
 * à la recherche d'un Governor ID. Ne coûte une requête que si la fiche a
 * plus de 24 h (ou n'existe pas encore), et jamais sous la réserve du jour.
 */
/** Fraîcheur visée quand un visiteur ouvre la fiche : au-delà d'1 h, mise à jour en direct. */
export const LIVE_STALE_MS = 60 * 60_000;

export async function ensureFreshPlayer(
  id: string,
  opts: { force?: boolean; waitSeconds?: number; staleMs?: number; liveFallback?: boolean } = {},
): Promise<RefreshOutcome> {
  if (!/^\d{1,12}$/.test(id)) return "not_found";
  if (!getMightPulse() && !getJeabslist()) return "disabled";

  const existing = await prisma.player.findUnique({ where: { id }, select: { refreshedAt: true, vip: true, _count: { select: { heroes: true } } } });
  const age = existing?.refreshedAt ? Date.now() - existing.refreshedAt.getTime() : Infinity;
  // La synchro de masse ne lit parfois que le profil de base : une fiche « à
  // jour » mais sans héros est quand même complétée quand quelqu'un l'ouvre.
  // Idem pour le VIP, absent des classements : seule la fiche complète le donne.
  const missingDetail = !!existing && (existing._count.heroes === 0 || existing.vip == null) && Date.now() - (detailTried.get(id) ?? 0) > DETAIL_RETRY_MS;
  const staleMs = opts.staleMs ?? SYNC.staleMs;
  if (!opts.force && age < staleMs && !missingDetail) return "fresh";
  if (missingDetail) detailTried.set(id, Date.now());

  const running = inflight.get(id);
  if (running) return running;
  const p = (async (): Promise<RefreshOutcome> => {
    try {
      const mp = await fromMightPulse(id, opts.waitSeconds, Math.min(3600, Math.round(staleMs / 1000)));
      // MightPulse d'abord (héros, équipement) ; Jeabslist si MightPulse n'a
      // rien donné, ou s'il met à jour en arrière-plan une fiche encore inconnue.
      // Fiche ouverte (ou bouton) : si la source principale met à jour plus tard ou ne
      // renvoie qu'un ancien relevé, on relit tout de suite le profil par la source secondaire.
      if (mp === "pending" && existing && opts.liveFallback) {
        const jl = await fromJeabslist(id);
        if (jl === "refreshed") return jl;
      }
      if (mp === "refreshed" || mp === "fresh" || (mp === "pending" && existing)) {
        await vipFromJeabslist(id);
        return mp;
      }
      const jl = await fromJeabslist(id);
      if (jl === "refreshed") return jl;
      if (jl === "disabled") return mp;
      // Les deux ont échoué : on garde l'explication la plus utile.
      return mp === "disabled" || mp === "not_found" ? jl : mp;
    } finally {
      inflight.delete(id);
    }
  })();
  inflight.set(id, p);
  return p;
}

async function fromMightPulse(id: string, waitSeconds?: number, maxAge = 3600): Promise<RefreshOutcome> {
  const client = getMightPulse();
  if (!client) return "disabled";
  const remaining = client.lastRate?.remainingDay;
  if (remaining != null && remaining <= 50) return "no_budget";
  try {
    const { data, status } = await client.player(id, { wait: waitSeconds ?? 8, maxAge });
    if (status === 202 || !data.player) return "pending";
    const obs = playerObservation.parse(envelopeToObservation(data));
    await ingestPlayer(obs, "MIGHTPULSE", { markRefreshed: true });
    return data.fresh ? "refreshed" : "pending";
  } catch (e) {
    if (e instanceof MightPulseError && e.status === 404) return "not_found";
    if (e instanceof MightPulseError && e.status === 429) return "no_budget";
    console.error("[refresh] joueur (MightPulse)", id, e);
    return "error";
  }
}

async function fromJeabslist(id: string): Promise<RefreshOutcome> {
  const client = getJeabslist();
  if (!client) return "disabled";
  try {
    const raw = await client.player(id);
    const obs = jlPlayerToObservation(raw, { heroNames: await heroNames() });
    if (!obs) return "not_found";
    await ingestPlayer(playerObservation.parse(obs), "JEABSLIST", { markRefreshed: true });
    await saveLooks(id, { troops: raw.troops_unlocked, skins: raw.decorations });
    return "refreshed";
  } catch (e) {
    if (e instanceof JeabslistError && e.code === "not_found") return "not_found";
    if (e instanceof JeabslistError && e.code === "quota") return "no_budget";
    console.error("[refresh] joueur (Jeabslist)", id, e);
    return "error";
  }
}

/**
 * MightPulse ne donne pas le VIP d'environ un joueur sur deux : on le complète
 * depuis Jeabslist (données stockées, 1 appel). VIP 0 = masqué, on ne l'écrit pas.
 */
async function vipFromJeabslist(id: string): Promise<void> {
  const client = getJeabslist();
  if (!client) return;
  const player = await prisma.player.findUnique({ where: { id }, select: { vip: true } });
  if (!player || player.vip != null) return;
  try {
    const vip = (await client.player(id, "on-demand", { cached: true })).vip;
    if (vip != null && vip > 0) await prisma.player.update({ where: { id }, data: { vip } });
  } catch {
    /* VIP facultatif : la fiche reste utilisable sans */
  }
}

/** Héros déjà connus (nom lisible), retrouvés par l'ID du jeu dans leur icône. */
export async function heroNames(): Promise<HeroNames> {
  const map: HeroNames = new Map();
  for (const h of await prisma.hero.findMany({ select: { id: true, name: true, iconUrl: true } })) {
    const gid = heroGameId(h.iconUrl);
    if (gid && !h.id.startsWith("hero-")) map.set(gid, { slug: h.id, name: h.name });
  }
  return map;
}
