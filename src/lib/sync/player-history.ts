import { prisma } from "@/lib/db";
import { transfersFromHistory } from "@/lib/ingest/transfers";
import { JeabslistError, type JlHistoryEntry } from "@/lib/sources/jeabslist";
import { getJeabslist } from "./client";

export type HistoryOutcome = "imported" | "fresh" | "disabled" | "not_found" | "error";

const REIMPORT_MS = 7 * 24 * 3600_000;
// Même joueur ouvert deux fois en même temps : un seul import.
const inflight = new Map<string, Promise<HistoryOutcome>>();

export interface TimelinePoint {
  at: Date;
  kingdomId: number;
  name: string;
  power?: number | null;
  entry?: JlHistoryEntry;
}

/** Changements de pseudo d'une chronologie (triée ou non). */
export function renamesFromTimeline(points: TimelinePoint[]) {
  const sorted = [...points].sort((a, b) => a.at.getTime() - b.at.getTime());
  const out: { oldName: string; newName: string; detectedAt: Date }[] = [];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].name && sorted[i - 1].name && sorted[i].name !== sorted[i - 1].name) {
      out.push({ oldName: sorted[i - 1].name, newName: sorted[i].name, detectedAt: sorted[i].at });
    }
  }
  return out;
}

/**
 * Relevés Jeabslist exploitables, du plus ancien au plus récent. La source
 * garde parfois deux relevés au même instant (ancien et nouveau pseudo, ancien
 * et nouveau royaume) : on n'en garde qu'un, celui qui porte le changement.
 */
export function historyPoints(entries: JlHistoryEntry[]): TimelinePoint[] {
  const valid = entries
    .flatMap((e) => {
      const at = new Date(e.recorded_at);
      if (Number.isNaN(at.getTime()) || !e.kingdom || !e.name) return [];
      return [{ at, kingdomId: e.kingdom, name: e.name, power: e.power ?? null, entry: e }];
    })
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const out: TimelinePoint[] = [];
  for (let i = 0; i < valid.length; ) {
    let j = i;
    while (j < valid.length && valid[j].at.getTime() === valid[i].at.getTime()) j++;
    const same = valid.slice(i, j);
    const prev = out.at(-1);
    out.push(prev ? (same.find((x) => x.name !== prev.name || x.kingdomId !== prev.kingdomId) ?? same[0]) : same[same.length - 1]);
    i = j;
  }
  return out;
}

const DAY = 24 * 3600_000;

/**
 * Importe l'historique d'un joueur (anciens pseudos, royaumes, puissance) : à la
 * première ouverture de sa fiche, puis au plus une fois par semaine. Les
 * transferts et changements de pseudo sont reconstruits sur la chronologie
 * complète (historique + nos propres relevés), sans doublons.
 */
export function ensurePlayerHistory(id: string): Promise<HistoryOutcome> {
  const running = inflight.get(id);
  if (running) return running;
  const p = importHistory(id).finally(() => inflight.delete(id));
  inflight.set(id, p);
  return p;
}

async function importHistory(id: string): Promise<HistoryOutcome> {
  const player = await prisma.player.findUnique({ where: { id }, select: { historyImportedAt: true } });
  if (!player) return "not_found";
  if (player.historyImportedAt && Date.now() - player.historyImportedAt.getTime() < REIMPORT_MS) return "fresh";
  const client = getJeabslist();
  if (!client) return "disabled";

  let entries: JlHistoryEntry[];
  try {
    entries = (await client.history(id)).history ?? [];
  } catch (e) {
    if (e instanceof JeabslistError && e.code !== "quota") {
      // Joueur inconnu de la source : on ne redemande pas avant une semaine.
      await prisma.player.update({ where: { id }, data: { historyImportedAt: new Date() } });
    }
    return "error";
  }
  const points = historyPoints(entries);

  await prisma.$transaction(async (tx) => {
    const ours = await tx.playerSnapshot.findMany({
      where: { playerId: id },
      select: { capturedAt: true, kingdomId: true, nickname: true, source: true },
    });
    // Relevés de puissance : ceux qu'on n'a pas déjà (même source, même instant).
    const known = new Set(ours.filter((s) => s.source === "JEABSLIST").map((s) => s.capturedAt.getTime()));
    const fresh = points.filter((pt) => !known.has(pt.at.getTime())).map((pt) => pt.entry!);
    for (const kid of new Set(fresh.map((e) => e.kingdom!))) {
      await tx.kingdom.upsert({ where: { id: kid }, create: { id: kid }, update: {} });
    }
    if (fresh.length) {
      await tx.playerSnapshot.createMany({
        data: fresh.map((e) => ({
          playerId: id,
          capturedAt: new Date(e.recorded_at),
          nickname: e.name!,
          kingdomId: e.kingdom!,
          castleLevel: e.town_hall_level ?? null,
          power: e.power != null ? BigInt(Math.round(e.power)) : null,
          kills: e.kills != null ? BigInt(Math.round(e.kills)) : null,
          source: "JEABSLIST" as const,
        })),
      });
    }

    // Nos relevés (hors ceux déjà importés de cet historique, déjà dans `points`).
    const timeline: TimelinePoint[] = [
      ...points,
      ...ours.filter((s) => s.source !== "JEABSLIST").map((s) => ({ at: s.capturedAt, kingdomId: s.kingdomId, name: s.nickname })),
    ];

    const existingT = await tx.transfer.findMany({ where: { playerId: id }, select: { fromKingdomId: true, toKingdomId: true, detectedAt: true } });
    for (const t of transfersFromHistory(timeline.map((pt) => ({ kingdomId: pt.kingdomId, capturedAt: pt.at })))) {
      const dup = existingT.some((x) => x.fromKingdomId === t.fromKingdomId && x.toKingdomId === t.toKingdomId && Math.abs(x.detectedAt.getTime() - t.detectedAt.getTime()) < 3 * DAY);
      if (dup) continue;
      for (const kid of [t.fromKingdomId, t.toKingdomId]) await tx.kingdom.upsert({ where: { id: kid }, create: { id: kid }, update: {} });
      const before = [...points].reverse().find((pt) => pt.at < t.detectedAt && pt.power != null);
      await tx.transfer.create({
        data: { playerId: id, fromKingdomId: t.fromKingdomId, toKingdomId: t.toKingdomId, detectedAt: t.detectedAt, powerAtTransfer: before?.power != null ? BigInt(Math.round(before.power)) : null },
      });
      existingT.push(t);
    }

    const existingN = await tx.playerNameChange.findMany({ where: { playerId: id }, select: { oldName: true, newName: true, detectedAt: true } });
    for (const n of renamesFromTimeline(timeline)) {
      const dup = existingN.some((x) => x.oldName === n.oldName && x.newName === n.newName && Math.abs(x.detectedAt.getTime() - n.detectedAt.getTime()) < 3 * DAY);
      if (dup) continue;
      await tx.playerNameChange.create({ data: { playerId: id, ...n } });
      existingN.push(n);
    }

    await tx.player.update({ where: { id }, data: { historyImportedAt: new Date() } });
  }, { timeout: 30_000 });
  return "imported";
}
