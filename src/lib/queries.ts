import { prisma } from "@/lib/db";
import { computeElo, type EloRating } from "@/lib/kvk/elo";
import type { KingdomStrength } from "@/lib/kvk/predict";

const DAY = 24 * 3600 * 1000;

export async function getEloTable(): Promise<Map<number, EloRating>> {
  const matches = await prisma.kvkMatch.findMany({
    include: { season: { select: { startsAt: true } } },
  });
  return computeElo(
    matches.map((m) => ({
      kingdomA: m.kingdomAId,
      kingdomB: m.kingdomBId,
      winner: m.winnerKingdomId,
      playedAt: m.season.startsAt,
    })),
  );
}

/** Force d'un royaume pour le modèle KvK : dernier snapshot + croissance sur 7 jours. */
export async function getKingdomStrength(
  kingdomId: number,
  elo?: Map<number, EloRating>,
): Promise<KingdomStrength | null> {
  const latest = await prisma.kingdomSnapshot.findFirst({
    where: { kingdomId },
    orderBy: { capturedAt: "desc" },
  });
  if (!latest) return null;
  const weekAgo = await prisma.kingdomSnapshot.findFirst({
    where: { kingdomId, capturedAt: { lte: new Date(latest.capturedAt.getTime() - 6 * DAY) } },
    orderBy: { capturedAt: "desc" },
  });
  const table = elo ?? (await getEloTable());
  const growth7d =
    weekAgo && weekAgo.totalPower > 0n
      ? Number(latest.totalPower - weekAgo.totalPower) / Number(weekAgo.totalPower)
      : null;
  return {
    kingdomId,
    totalPower: Number(latest.totalPower),
    activePower: latest.activePower != null ? Number(latest.activePower) : null,
    top100Power: latest.top100Power != null ? Number(latest.top100Power) : null,
    growth7d,
    elo: table.get(kingdomId) ?? null,
  };
}

/**
 * Forces de plusieurs royaumes en 2 requêtes (au lieu de 2 par royaume) :
 * dernière photo et photo d'au moins 6 jours avant, pour la croissance.
 */
export async function getKingdomStrengths(ids: number[], elo?: Map<number, EloRating>): Promise<Map<number, KingdomStrength>> {
  const out = new Map<number, KingdomStrength>();
  const unique = [...new Set(ids)].filter((n) => Number.isInteger(n) && n > 0);
  if (unique.length === 0) return out;
  const rows = await prisma.$queryRaw<
    { kingdomId: number; totalPower: bigint; activePower: bigint | null; top100Power: bigint | null; weekPower: bigint | null }[]
  >`
    SELECT l."kingdomId", l."totalPower", l."activePower", l."top100Power", w."totalPower" AS "weekPower"
    FROM (
      SELECT DISTINCT ON ("kingdomId") "kingdomId", "totalPower", "activePower", "top100Power", "capturedAt"
      FROM "KingdomSnapshot" WHERE "kingdomId" = ANY(${unique})
      ORDER BY "kingdomId", "capturedAt" DESC
    ) l
    LEFT JOIN LATERAL (
      SELECT "totalPower" FROM "KingdomSnapshot" w
      WHERE w."kingdomId" = l."kingdomId" AND w."capturedAt" <= l."capturedAt" - interval '6 days'
      ORDER BY w."capturedAt" DESC LIMIT 1
    ) w ON true`;
  const table = elo ?? (await getEloTable());
  for (const r of rows) {
    out.set(r.kingdomId, {
      kingdomId: r.kingdomId,
      totalPower: Number(r.totalPower),
      activePower: r.activePower != null ? Number(r.activePower) : null,
      top100Power: r.top100Power != null ? Number(r.top100Power) : null,
      growth7d: r.weekPower && r.weekPower > 0n ? Number(r.totalPower - r.weekPower) / Number(r.weekPower) : null,
      elo: table.get(r.kingdomId) ?? null,
    });
  }
  return out;
}

export async function searchPlayers(q: string, take = 30) {
  const term = q.trim();
  if (!term) return [];
  return prisma.player.findMany({
    where: /^\d+$/.test(term)
      ? { OR: [{ id: term }, { kingdomId: Number(term) }] }
      : { nickname: { contains: term, mode: "insensitive" } },
    include: { alliance: { select: { id: true, tag: true } } },
    orderBy: { power: { sort: "desc", nulls: "last" } },
    take,
  });
}

export async function getTopPlayers(take = 20, kingdomId?: number) {
  return prisma.player.findMany({
    where: { power: { not: null }, ...(kingdomId ? { kingdomId } : {}) },
    include: { alliance: { select: { id: true, tag: true } } },
    orderBy: { power: "desc" },
    take,
  });
}

/** Classement des royaumes à partir de leur dernier snapshot. */
export async function getKingdomRanking() {
  const rows = await prisma.$queryRaw<
    {
      kingdomId: number;
      totalPower: bigint;
      top100Power: bigint | null;
      activePlayers: number | null;
      playerCount: number;
      capturedAt: Date;
    }[]
  >`
    SELECT DISTINCT ON ("kingdomId")
      "kingdomId", "totalPower", "top100Power", "activePlayers", "playerCount", "capturedAt"
    FROM "KingdomSnapshot"
    ORDER BY "kingdomId", "capturedAt" DESC`;
  return rows.sort((a, b) => Number(b.totalPower - a.totalPower));
}

export async function getRecentTransfers(take = 50, kingdomId?: number) {
  return prisma.transfer.findMany({
    where: kingdomId ? { OR: [{ fromKingdomId: kingdomId }, { toKingdomId: kingdomId }] } : {},
    include: { player: { select: { id: true, nickname: true, power: true, avatarUrl: true } } },
    orderBy: { detectedAt: "desc" },
    take,
  });
}

export async function getPlayerFull(id: string) {
  return prisma.player.findUnique({
    where: { id },
    include: {
      alliance: true,
      heroes: { include: { hero: true }, orderBy: { power: { sort: "desc", nulls: "last" } } },
      gear: true,
      transfers: { orderBy: { detectedAt: "desc" } },
      nameHistory: { orderBy: { detectedAt: "desc" } },
      snapshots: { orderBy: { capturedAt: "asc" } },
    },
  });
}

export type PlayerFull = NonNullable<Awaited<ReturnType<typeof getPlayerFull>>>;

/** Saison en cours : la plus récente qui a des affiches (la suivante n'en a pas encore). */
export async function getLatestSeason() {
  return prisma.kvkSeason.findFirst({
    where: { matches: { some: {} } },
    orderBy: { number: "desc" },
    include: { matches: true },
  });
}
