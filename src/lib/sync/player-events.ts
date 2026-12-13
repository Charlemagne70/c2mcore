import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { compactPrep } from "@/lib/player-events";
import { JeabslistError, type JeabslistClient } from "@/lib/sources/jeabslist";

/** Note de préparation et scores d'événements : relus au plus une fois par 24 h hors bouton. */
export const PLAYER_EVENTS_STALE_MS = 24 * 3600_000;

const inflight = new Map<string, Promise<boolean>>();

/** Un seul appel en vol par (outil, joueur) ; « introuvable » note quand même la lecture. */
function once(key: string, job: () => Promise<boolean>): Promise<boolean> {
  let p = inflight.get(key);
  if (!p) {
    p = job().finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

const stale = (at: Date | null, staleMs: number) => !at || Date.now() - at.getTime() >= staleMs;

/** Relit la note de préparation KvK d'une fiche si elle est périmée. Renvoie true si elle a été relue. */
export async function ensurePrep(client: JeabslistClient | null, id: string, opts: { staleMs?: number } = {}): Promise<boolean> {
  if (!client) return false;
  const p = await prisma.player.findUnique({ where: { id }, select: { prepAt: true } });
  if (!p || !stale(p.prepAt, opts.staleMs ?? PLAYER_EVENTS_STALE_MS)) return false;
  return once(`prep:${id}`, async () => {
    try {
      const res = await client.call<unknown>("get_player_prep", { id }, "on-demand");
      await prisma.player.update({ where: { id }, data: { prep: compactPrep(res) as Prisma.InputJsonValue, prepAt: new Date() } });
      return true;
    } catch (e) {
      if (e instanceof JeabslistError && e.code === "not_found") await prisma.player.updateMany({ where: { id }, data: { prepAt: new Date() } });
      else if (!(e instanceof JeabslistError)) console.error("[prep]", id, e);
      else console.warn("[prep]", id, e.code, e.message);
      return false;
    }
  });
}

/** Relit les scores d'événements spéciaux d'une fiche s'ils sont périmés. Renvoie true s'ils ont été relus. */
export async function ensureEventScores(client: JeabslistClient | null, id: string, opts: { staleMs?: number } = {}): Promise<boolean> {
  if (!client) return false;
  const p = await prisma.player.findUnique({ where: { id }, select: { eventsAt: true } });
  if (!p || !stale(p.eventsAt, opts.staleMs ?? PLAYER_EVENTS_STALE_MS)) return false;
  return once(`events:${id}`, async () => {
    try {
      const res = await client.call<{ scores?: unknown[] }>("get_player_events", { id, limit: 100 }, "on-demand");
      const scores = Array.isArray(res.scores) ? res.scores : [];
      await prisma.player.update({ where: { id }, data: { eventScores: scores as Prisma.InputJsonValue, eventsAt: new Date() } });
      return true;
    } catch (e) {
      if (e instanceof JeabslistError && e.code === "not_found") await prisma.player.updateMany({ where: { id }, data: { eventsAt: new Date() } });
      else if (!(e instanceof JeabslistError)) console.error("[events joueur]", id, e);
      else console.warn("[events joueur]", id, e.code, e.message);
      return false;
    }
  });
}
