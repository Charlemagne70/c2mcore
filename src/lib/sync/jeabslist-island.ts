/**
 * Îles des joueurs (get_island) : relevé de fond du plus puissant au plus
 * petit, puis de nouveau tous les JEABSLIST_ISLAND_REFRESH_DAYS jours, avec un
 * plafond quotidien JEABSLIST_ISLAND_PER_DAY (quota classique, réserve
 * visiteurs intacte). Les fiches ouvertes relisent l'île si elle a plus de 24 h.
 */
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { JeabslistError, type JeabslistClient, type JlIsland } from "@/lib/sources/jeabslist";

export interface IslandReport {
  players: number;
  withIsland: number;
  failed: number;
  quotaReached: boolean;
  done: boolean;
}

const CONCURRENCY = 3;
let today = { day: "", count: 0 };
const utcDay = () => new Date().toISOString().slice(0, 10);

export const islandBudgetPerDay = () => Number(process.env.JEABSLIST_ISLAND_PER_DAY) || 10_000;
const refreshDays = () => Number(process.env.JEABSLIST_ISLAND_REFRESH_DAYS) || 14;
/** Une fiche ouverte relit l'île au plus une fois par 24 h. */
export const ISLAND_STALE_MS = 24 * 3600_000;

const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

/** Enregistre une réponse get_island ; renvoie true si une île a été trouvée. */
export async function saveIsland(id: string, res: JlIsland | null, at = new Date()): Promise<boolean> {
  const likes = int(res?.likes);
  const prosperity = int(res?.prosperity);
  if (!res || likes === null || prosperity === null) {
    await prisma.player.updateMany({ where: { id }, data: { islandAt: at } });
    return false;
  }
  const bonuses = (res.bonuses ?? [])
    .filter((b) => Number.isInteger(b?.id) && Number.isFinite(b?.value))
    .map((b) => ({ id: b.id, name: typeof b.name === "string" ? b.name.slice(0, 80) : null, value: b.value, percent: b.percent !== false }));
  const captured = res.captured_at ? new Date(res.captured_at) : at;
  const data = {
    likes,
    prosperity,
    bonuses: bonuses as unknown as Prisma.InputJsonValue,
    placedObjects: int(res.placed_objects),
    imageHash: typeof res.image_hash === "string" && /^[0-9a-f]{64}$/.test(res.image_hash) ? res.image_hash : null,
    renderedAt: res.rendered_at && !Number.isNaN(Date.parse(res.rendered_at)) ? new Date(res.rendered_at) : null,
    capturedAt: Number.isNaN(captured.getTime()) ? at : captured,
  };
  // Joueur inconnu de notre base : rien à rattacher.
  const exists = await prisma.player.updateMany({ where: { id }, data: { islandAt: at } });
  if (!exists.count) return false;
  await prisma.playerIsland.upsert({ where: { playerId: id }, create: { playerId: id, ...data }, update: data });
  return true;
}

async function nextPlayers(take: number, exclude: Set<string>) {
  const cutoff = new Date(Date.now() - refreshDays() * 86_400_000);
  const rows = await prisma.player.findMany({
    where: { power: { not: null }, OR: [{ islandAt: null }, { islandAt: { lt: cutoff } }] },
    orderBy: { power: "desc" },
    select: { id: true },
    take: take + exclude.size,
  });
  return rows.map((r) => r.id).filter((id) => !exclude.has(id)).slice(0, take);
}

export async function runJeabslistIsland(client: JeabslistClient, opts: { maxMs?: number; log?: (m: string) => void } = {}): Promise<IslandReport> {
  const log = opts.log ?? console.log;
  const deadline = Date.now() + (opts.maxMs ?? 10 * 60_000);
  if (today.day !== utcDay()) today = { day: utcDay(), count: 0 };
  const r: IslandReport = { players: 0, withIsland: 0, failed: 0, quotaReached: false, done: false };
  const inflight = new Set<string>();
  let queue: string[] = [];
  let stop = false;
  let consecutiveErrors = 0;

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
    while (!stop && Date.now() < deadline && today.count < islandBudgetPerDay()) {
      const id = await take();
      if (!id) return;
      inflight.add(id);
      today.count++;
      try {
        const res = await client.island(id, "background");
        r.players++;
        if (await saveIsland(id, res)) r.withIsland++;
        consecutiveErrors = 0;
      } catch (e) {
        if (e instanceof JeabslistError && e.code === "quota") {
          r.quotaReached = stop = true;
          return;
        }
        r.failed++;
        // Île introuvable ou refusée : on la marque pour passer au suivant.
        if (e instanceof JeabslistError && (e.code === "not_found" || e.code === "tool")) await saveIsland(id, null);
        else if (++consecutiveErrors >= 20) {
          log(`[island] trop d'erreurs d'affilée, pause : ${(e as Error).message.slice(0, 160)}`);
          stop = true;
          return;
        }
      } finally {
        inflight.delete(id);
      }
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  if (today.count >= islandBudgetPerDay()) r.quotaReached = true;
  return r;
}

export type IslandStatus = "ok" | "none" | "unavailable";

const inflightIsland = new Map<string, Promise<void>>();

/**
 * Île d'une fiche ouverte : relue dans le jeu si elle n'a jamais été relevée
 * ou date de plus de 24 h (un seul appel même à plusieurs visiteurs).
 */
export async function ensureIsland(
  client: JeabslistClient | null,
  id: string,
  opts: { staleMs?: number } = {},
): Promise<{ status: IslandStatus; fetched: boolean }> {
  const read = () => prisma.player.findUnique({ where: { id }, select: { islandAt: true, island: { select: { playerId: true } } } });
  let p = await read();
  if (!p) return { status: "unavailable", fetched: false };
  let fetched = false;
  const stale = !p.islandAt || Date.now() - p.islandAt.getTime() >= (opts.staleMs ?? ISLAND_STALE_MS);
  if (stale && client) {
    let job = inflightIsland.get(id);
    if (!job) {
      job = (async () => {
        try {
          await saveIsland(id, await client.island(id, "on-demand"));
        } catch (e) {
          if (e instanceof JeabslistError && e.code === "not_found") await saveIsland(id, null);
          else if (!(e instanceof JeabslistError)) console.error("[island] fiche", id, e);
        }
      })().finally(() => inflightIsland.delete(id));
      inflightIsland.set(id, job);
    }
    await job;
    fetched = true;
    p = await read();
  }
  return { status: p?.island ? "ok" : p?.islandAt ? "none" : "unavailable", fetched };
}

/** Une île se re-rend au plus une fois par 24 h ; un appel en vol par île. */
export const RENDER_STALE_MS = 24 * 3600_000;
const renderInflight = new Map<string, Promise<RenderState>>();
/**
 * Dernière image confirmée prête par la source, par île : la source peut
 * renvoyer son image en cache (date de rendu ancienne), on ne la redemande
 * alors pas avant le délai demandé.
 */
const renderAsked = new Map<string, number>();

export type RenderState =
  | { status: "ready"; fetched: boolean }
  | { status: "rendering"; retryAfter: number }
  | { status: "unavailable" };

/**
 * Image à jour d'une île : demande un rendu si l'image manque ou a plus de
 * 24 h, puis enregistre l'empreinte quand elle est prête.
 */
export async function ensureIslandRender(client: JeabslistClient | null, id: string, opts: { staleMs?: number } = {}): Promise<RenderState> {
  const isl = await prisma.playerIsland.findUnique({ where: { playerId: id }, select: { imageHash: true, renderedAt: true } });
  if (!isl || !client) return { status: "unavailable" };
  const staleMs = opts.staleMs ?? RENDER_STALE_MS;
  const seen = Math.max(isl.renderedAt?.getTime() ?? 0, renderAsked.get(id) ?? 0);
  if (isl.imageHash && Date.now() - seen < staleMs) return { status: "ready", fetched: false };
  let job = renderInflight.get(id);
  if (!job) {
    job = (async (): Promise<RenderState> => {
      try {
        const r = await client.islandRender(id);
        if (!r.ready) return { status: "rendering", retryAfter: r.retryAfter };
        const renderedAt = r.renderedAt && !Number.isNaN(Date.parse(r.renderedAt)) ? new Date(r.renderedAt) : new Date();
        await prisma.playerIsland.update({ where: { playerId: id }, data: { imageHash: r.imageHash, renderedAt } });
        if (renderAsked.size > 5000) renderAsked.clear();
        renderAsked.set(id, Date.now());
        return { status: "ready", fetched: true };
      } catch (e) {
        if (e instanceof JeabslistError) console.warn("[island] rendu", id, e.code, e.message);
        else console.error("[island] rendu", id, e);
        return { status: "unavailable" };
      }
    })().finally(() => renderInflight.delete(id));
    renderInflight.set(id, job);
  }
  return job;
}
