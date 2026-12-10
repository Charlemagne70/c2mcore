/**
 * Carte live d'un royaume.
 *
 * Jeabslist ne sert les villes et le territoire que par alliance (ou par petit
 * carré), et coupe les grosses réponses : on lit donc
 *   1. les bâtiments stratégiques et QG d'alliance (1 appel) ;
 *   2. puis, pour chaque alliance qui a un QG, son territoire complet (1 appel chacune).
 * Les avant-postes viennent de MightPulse (propriétaire, protection).
 * Le tout est gardé en base 1 h : ~20 appels par royaume et par heure au plus.
 */
import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getJeabslist, getMightPulse } from "@/lib/sync/client";
import { listOf } from "@/lib/sources/mightpulse";
import { parseMapReply, type JlMapEntity } from "./parse";

export const MAP_MAX_AGE_MS = (Number(process.env.MAP_CACHE_MINUTES) || 60) * 60_000;
const MAX_ALLIANCES = Number(process.env.MAP_MAX_ALLIANCES) || 30;

/** Codes compacts des éléments de territoire. */
export const KIND = { flag: 0, mine: 1, hall: 2, trap: 3, resource: 4 } as const;
const KIND_OF: Record<string, number> = { alliance_flag: 0, alliance_mine: 1, alliance_hall: 2, alliance_trap: 3, alliance_resource: 4 };
const STRATEGIC = new Set(["fort", "capital", "tower", "world_boss", "nest"]);

export interface MapAlliance {
  id: number;
  tag: string;
  name: string | null;
  power: number | null;
  /** Rang de couleur (0–7), -1 = gris « autres ». */
  color: number;
  flags: number;
  mines: number;
  cities: number;
}
export interface MapCity { x: number; y: number; a: number; name: string; lvl: number | null; seenAt: string | null }
export interface MapStructure { type: string; x: number; y: number; a: number; tag: string | null }
export interface MapOutpost { id: number; x: number | null; y: number | null; tag: string | null; state: string | null; endsAt: string | null; level: number | null }

export interface KingdomMapData {
  kid: number;
  bound: number;
  observedAt: string | null;
  stale: boolean;
  fetchedAt: string;
  /** Certaines réponses étaient tronquées ou en échec : carte incomplète. */
  partial: boolean;
  alliances: MapAlliance[];
  /** Territoire : [code, x, y, index d'alliance]. */
  tiles: [number, number, number, number][];
  cities: MapCity[];
  structures: MapStructure[];
  outposts: MapOutpost[];
}

const inflight = new Map<number, Promise<KingdomMapData | null>>();

/** Carte en cache si elle a moins d'1 h, sinon relue (une seule lecture à la fois par royaume). */
export async function getKingdomMap(kid: number, opts: { force?: boolean } = {}): Promise<KingdomMapData | null> {
  const cached = await prisma.kingdomMap.findUnique({ where: { kingdomId: kid } });
  // Une carte incomplète (appels refusés) est retentée après 5 min, pas 1 h.
  const maxAge = (cached?.data as { partial?: boolean } | undefined)?.partial ? 5 * 60_000 : MAP_MAX_AGE_MS;
  if (cached && !opts.force && Date.now() - cached.fetchedAt.getTime() < maxAge) return cached.data as unknown as KingdomMapData;
  const running = inflight.get(kid);
  if (running) return running;
  const p = buildKingdomMap(kid)
    .then(async (data) => {
      if (!data) return (cached?.data as unknown as KingdomMapData) ?? null;
      await prisma.kingdomMap.upsert({
        where: { kingdomId: kid },
        create: { kingdomId: kid, data: data as unknown as Prisma.InputJsonValue, observedAt: data.observedAt ? new Date(data.observedAt) : null },
        update: { data: data as unknown as Prisma.InputJsonValue, observedAt: data.observedAt ? new Date(data.observedAt) : null, fetchedAt: new Date() },
      });
      return data;
    })
    .catch(() => (cached?.data as unknown as KingdomMapData) ?? null)
    .finally(() => inflight.delete(kid));
  inflight.set(kid, p);
  return p;
}

async function buildKingdomMap(kid: number): Promise<KingdomMapData | null> {
  const jl = getJeabslist();
  if (!jl) return null;
  let partial = false;

  // 1. QG et bâtiments stratégiques (sans drapeaux ni mines, trop nombreux).
  const head = parseMapReply(
    await jl.call("get_kingdom_map", { kid, cached: true, limit: 5000, kinds: "alliance_hall,fort,capital,tower,world_boss,nest" }),
  );
  partial ||= head.cut;

  const allianceTags = new Map<number, string>();
  const halls = new Map<number, number>();
  for (const e of head.entities) {
    if (!e.alliance_id || !e.alliance) continue;
    allianceTags.set(e.alliance_id, e.alliance);
    if (e.type === "alliance_hall") halls.set(e.alliance_id, (halls.get(e.alliance_id) ?? 0) + 1);
  }

  // Puissance connue des alliances du royaume, pour l'ordre des couleurs.
  const known = await prisma.$queryRaw<{ tag: string; name: string; power: bigint | null }[]>`
    SELECT a.tag, a.name, s.power FROM "Alliance" a
    LEFT JOIN LATERAL (SELECT power FROM "AllianceSnapshot" WHERE "allianceId" = a.id ORDER BY "capturedAt" DESC LIMIT 1) s ON true
    WHERE a."kingdomId" = ${kid}`;
  const byTag = new Map(known.map((k) => [k.tag, k]));
  const ranked = [...allianceTags.entries()]
    .map(([id, tag]) => ({ id, tag, power: Number(byTag.get(tag)?.power ?? 0) > 0 ? Number(byTag.get(tag)!.power) : null }))
    // À lire en priorité : puissance connue, sinon nombre de QG (taille du territoire).
    .sort((a, b) => (b.power ?? -1) - (a.power ?? -1) || (halls.get(b.id) ?? 0) - (halls.get(a.id) ?? 0))
    .slice(0, MAX_ALLIANCES);

  // 2. Territoire de chaque alliance (3 appels en parallèle au plus).
  const perAlliance = new Map<number, JlMapEntity[]>();
  const fetchAll = async (list: typeof ranked) => {
    const queue = [...list];
    const failed: typeof ranked = [];
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        for (let a = queue.shift(); a; a = queue.shift()) {
          try {
            const r = parseMapReply(await jl.call("get_kingdom_map", { kid, cached: true, limit: 5000, alliance_id: a.id }));
            partial ||= r.cut;
            perAlliance.set(a.id, r.entities);
          } catch {
            failed.push(a);
          }
        }
      }),
    );
    return failed;
  };
  const failed = await fetchAll(ranked);
  // Une seconde chance, une par une (limite par minute de Jeabslist).
  for (const a of failed) {
    try {
      perAlliance.set(a.id, parseMapReply(await jl.call("get_kingdom_map", { kid, cached: true, limit: 5000, alliance_id: a.id })).entities);
    } catch {
      partial = true;
    }
  }

  // Ordre (et couleurs) : puissance connue, sinon taille du territoire.
  const size = (id: number) => (perAlliance.get(id) ?? []).filter((e) => e.type === "alliance_flag" || e.type === "alliance_mine").length;
  const ordered = [...ranked].sort((a, b) => (b.power ?? -1) - (a.power ?? -1) || size(b.id) - size(a.id));
  const alliances: MapAlliance[] = ordered.map((a, i) => ({
    id: a.id,
    tag: a.tag,
    name: byTag.get(a.tag)?.name ?? null,
    power: a.power,
    color: i < 8 ? i : -1,
    flags: 0,
    mines: 0,
    cities: 0,
  }));
  const idx = new Map(alliances.map((a, i) => [a.id, i]));

  const tiles: KingdomMapData["tiles"] = [];
  const cities: MapCity[] = [];
  const seen = new Set<string>();
  for (const [aid, list] of perAlliance) {
    const ai = idx.get(aid) ?? -1;
    for (const e of list) {
      const key = `${e.type}:${e.x}:${e.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (e.type === "city") {
        cities.push({ x: e.x, y: e.y, a: ai, name: e.name ?? "?", lvl: e.town_hall_level ?? null, seenAt: e.seen_at ?? null });
        if (ai >= 0) alliances[ai].cities++;
        continue;
      }
      const code = KIND_OF[e.type];
      if (code == null) continue;
      tiles.push([code, e.x, e.y, ai]);
      if (ai >= 0 && code === KIND.flag) alliances[ai].flags++;
      if (ai >= 0 && code === KIND.mine) alliances[ai].mines++;
    }
  }
  // QG d'alliances non détaillées (au-delà de la limite) : au moins leur position.
  for (const e of head.entities) {
    if (e.type === "alliance_hall" && !seen.has(`alliance_hall:${e.x}:${e.y}`)) tiles.push([KIND.hall, e.x, e.y, idx.get(e.alliance_id ?? -1) ?? -1]);
  }

  const structures: MapStructure[] = head.entities
    .filter((e) => STRATEGIC.has(e.type))
    .map((e) => ({ type: e.type, x: e.x, y: e.y, a: idx.get(e.alliance_id ?? -1) ?? -1, tag: e.alliance ?? null }));

  return {
    kid,
    bound: head.bound ?? 1200,
    observedAt: head.observed_at ?? null,
    stale: !!head.stale,
    fetchedAt: new Date().toISOString(),
    partial,
    alliances,
    tiles,
    cities,
    structures,
    outposts: await fetchOutposts(kid),
  };
}

/** Avant-postes MightPulse (lecture tolérante : champs selon la doc, sans garantie de position). */
async function fetchOutposts(kid: number): Promise<MapOutpost[]> {
  const mp = getMightPulse();
  if (!mp) return [];
  try {
    const { data } = await mp.get<Record<string, unknown>>(`/kingdoms/${kid}/outposts`);
    return listOf<Record<string, unknown>>(data, "outposts", "items", "results").map((o) => {
      const owner = (o.owner ?? o.alliance ?? o.owner_alliance) as Record<string, unknown> | string | null | undefined;
      const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
      const end = num(o.end_ts) ?? num(o.ends_at) ?? (num(o.time_remaining_s) != null ? Math.round(Date.now() / 1000 + num(o.time_remaining_s)!) : null);
      return {
        id: num(o.outpost_id) ?? num(o.id) ?? 0,
        x: num(o.x) ?? num((o.pos as Record<string, unknown> | undefined)?.x),
        y: num(o.y) ?? num((o.pos as Record<string, unknown> | undefined)?.y),
        tag: typeof owner === "string" ? owner : ((owner?.abbr ?? owner?.tag ?? o.alliance_abbr ?? null) as string | null),
        state: (o.status ?? o.state ?? (o.protected === true ? "protected" : o.vulnerable === true ? "vulnerable" : null)) as string | null,
        endsAt: end ? new Date(end * 1000).toISOString() : null,
        level: num(o.level),
      };
    });
  } catch {
    return [];
  }
}
