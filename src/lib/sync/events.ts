/**
 * Calendrier d'événements d'un royaume : MightPulse (Mighty) d'abord,
 * Jeabslist en secours. Relu au plus toutes les 6 h, à la consultation.
 */
import { prisma } from "@/lib/db";
import type { JlCalendar } from "@/lib/sources/jeabslist";
import type { MpKingdomEvents } from "@/lib/sources/mightpulse";
import { getJeabslist, getMightPulse } from "./client";

export interface EventInput {
  name: string;
  category: string;
  beginAt: Date;
  endAt: Date;
}

const MAX_AGE_MS = 6 * 3600_000;

export function fromMightPulse(d: MpKingdomEvents): EventInput[] {
  return (d.categories ?? []).flatMap((c) =>
    (c.events ?? []).map((e) => ({ name: e.name, category: e.category || c.name, beginAt: new Date(e.begin_ts * 1000), endAt: new Date(e.end_ts * 1000) })),
  );
}

export function fromJeabslist(d: JlCalendar): EventInput[] {
  const sections = new Map((d.sections ?? []).map((s) => [s.key, s.name]));
  return (d.activities ?? []).map((a) => ({
    name: a.name,
    category: sections.get(a.section) ?? a.section,
    beginAt: new Date(a.begin_ts * 1000),
    endAt: new Date(a.end_ts * 1000),
  }));
}

const valid = (e: EventInput) => e.name && !Number.isNaN(e.beginAt.getTime()) && !Number.isNaN(e.endAt.getTime()) && e.endAt > e.beginAt;

/** Relit le calendrier d'un royaume si la dernière lecture a plus de 6 h. */
export async function ensureKingdomEvents(kid: number): Promise<"fresh" | "refreshed" | "unavailable"> {
  const k = await prisma.kingdom.findUnique({ where: { id: kid }, select: { eventsSyncedAt: true } });
  if (!k) return "unavailable";
  if (k.eventsSyncedAt && Date.now() - k.eventsSyncedAt.getTime() < MAX_AGE_MS) return "fresh";

  let events: EventInput[] | null = null;
  let source: "MIGHTPULSE" | "JEABSLIST" = "MIGHTPULSE";
  const mp = getMightPulse();
  if (mp) {
    try {
      events = fromMightPulse((await mp.kingdomEvents(kid)).data);
    } catch (e) {
      console.warn(`[events] MightPulse ${kid} :`, e instanceof Error ? e.message : e);
      events = null; // compte non Mighty, quota ou panne : on tente Jeabslist
    }
  }
  const jl = getJeabslist();
  if (!events?.length && jl) {
    try {
      events = fromJeabslist(await jl.calendar(kid));
      source = "JEABSLIST";
    } catch {
      events = null;
    }
  }
  if (!events) return "unavailable";

  const rows = events.filter(valid).map((e) => ({ kingdomId: kid, name: e.name.slice(0, 80), category: e.category.slice(0, 40), beginAt: e.beginAt, endAt: e.endAt, source }));
  await prisma.$transaction([
    prisma.kingdomEvent.deleteMany({ where: { kingdomId: kid } }),
    prisma.kingdomEvent.createMany({ data: rows, skipDuplicates: true }),
    prisma.kingdom.update({ where: { id: kid }, data: { eventsSyncedAt: new Date() } }),
  ]);
  return "refreshed";
}

/** Événements en cours et à venir (30 jours) d'un royaume. */
export async function upcomingEvents(kid: number) {
  const now = new Date();
  return prisma.kingdomEvent.findMany({
    where: { kingdomId: kid, endAt: { gt: now }, beginAt: { lt: new Date(now.getTime() + 30 * 86_400_000) } },
    orderBy: [{ beginAt: "asc" }, { name: "asc" }],
  });
}
