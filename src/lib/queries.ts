import { memo } from "@/lib/cache";
import type { PastMatch } from "@/lib/kvk/history";
import { prisma } from "@/lib/db";
import { computeElo, type EloRating } from "@/lib/kvk/elo";
import type { KingdomStrength } from "@/lib/kvk/predict";

const DAY = 24 * 3600 * 1000;

export function getEloTable(): Promise<Map<number, EloRating>> {
  return memo("elo", 10 * 60_000, computeEloTable);
}

async function computeEloTable(): Promise<Map<number, EloRating>> {
  const matches = await prisma.kvkMatch.findMany({
    select: { kingdomAId: true, kingdomBId: true, winnerKingdomId: true, season: { select: { startsAt: true } } },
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
      island: true,
      ranks: true,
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

/** Classement mondial des gouverneurs par puissance ou par kills. */
export async function getPlayerRanking(by: "power" | "kills", take = 500) {
  return prisma.player.findMany({
    where: { [by]: { not: null } },
    include: { alliance: { select: { id: true, tag: true } } },
    orderBy: { [by]: "desc" },
    take,
  });
}

/** Classement des alliances d'après leur dernier relevé. */
export async function getAllianceRanking(take = 300) {
  return prisma.$queryRaw<
    { id: string; tag: string; name: string; kingdomId: number; flagUrl: string | null; power: bigint; kills: bigint | null; memberCount: number }[]
  >`
    SELECT a.id, a.tag, a.name, a."kingdomId", a."flagUrl", s.power, s.kills, s."memberCount"
    FROM "Alliance" a
    JOIN LATERAL (
      SELECT power, kills, "memberCount" FROM "AllianceSnapshot"
      WHERE "allianceId" = a.id ORDER BY "capturedAt" DESC LIMIT 1
    ) s ON true
    ORDER BY s.power DESC
    LIMIT ${take}`;
}

/** Chiffres clés de l'accueil. */
export async function getSiteStats() {
  const [row] = await prisma.$queryRaw<{ players: bigint; alliances: bigint; kingdoms: bigint; matches: bigint; transfers: bigint }[]>`
    SELECT
      (SELECT count(*) FROM "Player") AS players,
      (SELECT count(*) FROM "Alliance") AS alliances,
      (SELECT count(DISTINCT "kingdomId") FROM "KingdomSnapshot") AS kingdoms,
      (SELECT count(*) FROM "KvkMatch" WHERE "winnerKingdomId" IS NOT NULL) AS matches,
      (SELECT count(*) FROM "Transfer" WHERE "detectedAt" > now() - interval '30 days') AS transfers`;
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number(v)])) as Record<keyof typeof row, number>;
}

/** Royaumes qui ont le plus gagné de puissance sur 7 jours (d'après MightPulse). */
export async function getKingdomGrowth(take = 8) {
  const rows = await prisma.$queryRaw<{ kingdomId: number; totalPower: bigint; gain: bigint }[]>`
    SELECT * FROM (
      SELECT DISTINCT ON ("kingdomId") "kingdomId", "totalPower", "powerGain7d" AS gain
      FROM "KingdomSnapshot"
      WHERE "powerGain7d" IS NOT NULL AND "capturedAt" > now() - interval '3 days'
      ORDER BY "kingdomId", "capturedAt" DESC
    ) k
    ORDER BY gain DESC
    LIMIT ${take}`;
  return rows.map((r) => ({ ...r, pct: r.totalPower > r.gain ? Number(r.gain) / Number(r.totalPower - r.gain) : null }));
}

/** Bilan des transferts par royaume sur une période : entrées, sorties, solde. */
export async function getTransferFlows(days = 30, take = 10) {
  const rows = await prisma.$queryRaw<{ kingdomId: number; incoming: bigint; outgoing: bigint; powerIn: bigint | null; powerOut: bigint | null }[]>`
    SELECT k AS "kingdomId",
      count(*) FILTER (WHERE dir = 1) AS incoming,
      count(*) FILTER (WHERE dir = -1) AS outgoing,
      sum(p) FILTER (WHERE dir = 1) AS "powerIn",
      sum(p) FILTER (WHERE dir = -1) AS "powerOut"
    FROM (
      SELECT "toKingdomId" AS k, 1 AS dir, "powerAtTransfer" AS p FROM "Transfer" WHERE "detectedAt" > now() - make_interval(days => ${days})
      UNION ALL
      SELECT "fromKingdomId", -1, "powerAtTransfer" FROM "Transfer" WHERE "detectedAt" > now() - make_interval(days => ${days})
    ) t
    GROUP BY k`;
  const flows = rows.map((r) => ({
    kingdomId: r.kingdomId,
    incoming: Number(r.incoming),
    outgoing: Number(r.outgoing),
    net: Number(r.incoming) - Number(r.outgoing),
    netPower: Number(r.powerIn ?? 0n) - Number(r.powerOut ?? 0n),
  }));
  const byPower = [...flows].sort((a, b) => b.netPower - a.netPower);
  return { gainers: byPower.filter((f) => f.netPower > 0).slice(0, take), losers: byPower.filter((f) => f.netPower < 0).reverse().slice(0, take) };
}

/** Part des gouverneurs suivis (avec équipe connue) qui alignent chaque héros. */
export async function getHeroUsage(): Promise<{ total: number; byHero: Map<string, number> }> {
  const [players, rows] = await Promise.all([
    prisma.playerHero.findMany({ distinct: ["playerId"], select: { playerId: true } }),
    prisma.playerHero.groupBy({ by: ["heroId"], _count: { _all: true } }),
  ]);
  return { total: players.length, byHero: new Map(rows.map((r) => [r.heroId, r._count._all])) };
}

export interface KingdomBoardRow {
  id: number;
  power: number;
  top100: number | null;
  gain: number | null;
  pct: number | null;
  kills: number | null;
  players: number;
  active: number | null;
  alliances: number | null;
  /** Ouverture du royaume (ms epoch). */
  opened: number | null;
  games: number;
  wins: number;
  elo: number | null;
  /** Rang en puissance aujourd'hui et il y a 7 jours (puissance − progression). */
  rank: number;
  prevRank: number | null;
}

/** Classement complet des royaumes : dernier relevé, âge, palmarès KvK et Elo. */
export function getKingdomBoard(): Promise<KingdomBoardRow[]> {
  return memo("kingdom-board", 5 * 60_000, computeKingdomBoard);
}

async function computeKingdomBoard(): Promise<KingdomBoardRow[]> {
  const [rows, elo] = await Promise.all([
    prisma.$queryRaw<
      {
        kingdomId: number;
        totalPower: bigint;
        top100Power: bigint | null;
        powerGain7d: bigint | null;
        totalKills: bigint | null;
        playerCount: number;
        activePlayers: number | null;
        allianceCount: number | null;
        openedAt: Date | null;
        games: bigint | null;
        wins: bigint | null;
      }[]
    >`
      WITH l AS (
        SELECT DISTINCT ON ("kingdomId") "kingdomId", "totalPower", "top100Power", "powerGain7d", "totalKills", "playerCount", "activePlayers", "allianceCount"
        FROM "KingdomSnapshot" ORDER BY "kingdomId", "capturedAt" DESC
      ), rec AS (
        SELECT k, count(*) FILTER (WHERE w IS NOT NULL) AS games, count(*) FILTER (WHERE w = k) AS wins
        FROM (
          SELECT "kingdomAId" AS k, "winnerKingdomId" AS w FROM "KvkMatch"
          UNION ALL SELECT "kingdomBId", "winnerKingdomId" FROM "KvkMatch"
        ) x GROUP BY k
      )
      SELECT l.*, kd."openedAt", rec.games, rec.wins
      FROM l JOIN "Kingdom" kd ON kd.id = l."kingdomId" LEFT JOIN rec ON rec.k = l."kingdomId"`,
    getEloTable(),
  ]);
  const out: KingdomBoardRow[] = rows.map((r) => {
    const power = Number(r.totalPower);
    const gain = r.powerGain7d != null ? Number(r.powerGain7d) : null;
    return {
      id: r.kingdomId,
      power,
      top100: r.top100Power != null ? Number(r.top100Power) : null,
      gain,
      pct: gain != null && power - gain > 0 ? gain / (power - gain) : null,
      kills: r.totalKills != null ? Number(r.totalKills) : null,
      players: r.playerCount,
      active: r.activePlayers,
      alliances: r.allianceCount,
      opened: r.openedAt?.getTime() ?? null,
      games: Number(r.games ?? 0),
      wins: Number(r.wins ?? 0),
      elo: elo.get(r.kingdomId)?.rating != null ? Math.round(elo.get(r.kingdomId)!.rating) : null,
      rank: 0,
      prevRank: null,
    };
  });
  out.sort((a, b) => b.power - a.power).forEach((r, i) => (r.rank = i + 1));
  [...out]
    .filter((r) => r.gain != null)
    .sort((a, b) => b.power - b.gain! - (a.power - a.gain!))
    .forEach((r, i) => (r.prevRank = i + 1));
  return out;
}

/** Toutes les affiches KvK jouées ou en cours, allégées (bilans, séries, faits marquants). */
export function getPastMatches(): Promise<PastMatch[]> {
  return memo("kvk-past", 10 * 60_000, async () => {
    const rows = await prisma.kvkMatch.findMany({
      select: {
        kingdomAId: true, kingdomBId: true, winnerKingdomId: true, prepWinnerId: true, outcome: true, scoreA: true, scoreB: true,
        season: { select: { number: true } },
      },
    });
    return rows.map((r) => ({
      season: r.season.number,
      a: r.kingdomAId,
      b: r.kingdomBId,
      winner: r.winnerKingdomId,
      prepWinner: r.prepWinnerId,
      outcome: r.outcome,
      scoreA: r.scoreA != null ? Number(r.scoreA) : null,
      scoreB: r.scoreB != null ? Number(r.scoreB) : null,
    }));
  });
}

/**
 * Faits marquants de l'accueil (gardés 10 min) : plus forte progression d'un
 * gouverneur sur 7 jours (parmi les 3 000 plus puissants), héros le plus joué
 * et gouverneurs ajoutés en 24 h.
 */
export function getHomeHighlights() {
  return memo("home-highlights", 10 * 60_000, async () => {
    const [climbers, heroes, added] = await Promise.all([
      prisma.$queryRaw<{ id: string; nickname: string; avatarUrl: string | null; kingdomId: number; gain: bigint; before: bigint }[]>`
        SELECT p.id, p.nickname, p."avatarUrl", p."kingdomId", p.power - s.power AS gain, s.power AS before
        FROM (SELECT id, nickname, "avatarUrl", "kingdomId", power FROM "Player" WHERE power IS NOT NULL ORDER BY power DESC LIMIT 3000) p
        -- Point de départ : le plus haut relevé entre 9 et 7 jours avant, pour
        -- qu'un relevé aberrant isolé (creux) ne fabrique pas une fausse progression.
        CROSS JOIN LATERAL (
          SELECT max(power) AS power FROM "PlayerSnapshot"
          WHERE "playerId" = p.id AND "capturedAt" BETWEEN now() - interval '9 days' AND now() - interval '7 days' AND power IS NOT NULL
        ) s
        WHERE s.power IS NOT NULL
        ORDER BY gain DESC LIMIT 1`,
      prisma.$queryRaw<{ heroId: string; name: string; iconUrl: string | null; rarity: string; owners: bigint; total: bigint }[]>`
        SELECT h."heroId", hh.name, hh."iconUrl", hh.rarity, count(*) AS owners,
               (SELECT count(DISTINCT "playerId") FROM "PlayerHero") AS total
        FROM "PlayerHero" h JOIN "Hero" hh ON hh.id = h."heroId"
        GROUP BY h."heroId", hh.name, hh."iconUrl", hh.rarity
        ORDER BY owners DESC LIMIT 1`,
      prisma.player.count({ where: { createdAt: { gt: new Date(Date.now() - 24 * 3600_000) } } }),
    ]);
    const c = climbers[0];
    const h = heroes[0];
    return {
      climber: c && c.gain > 0n ? { ...c, pct: c.before > 0n ? Number(c.gain) / Number(c.before) : null } : null,
      hero: h ? { ...h, share: Number(h.total) > 0 ? Number(h.owners) / Number(h.total) : null } : null,
      added,
    };
  });
}

/** Place d'une île parmi les îles relevées de son royaume (par prospérité). */
export async function getIslandRank(kingdomId: number, prosperity: number) {
  const [above, total] = await Promise.all([
    prisma.playerIsland.count({ where: { prosperity: { gt: prosperity }, player: { kingdomId } } }),
    prisma.playerIsland.count({ where: { player: { kingdomId } } }),
  ]);
  return { rank: above + 1, total };
}

export type IslandSort = "prosperity" | "likes";

/** Classement des îles relevées, monde entier ou un royaume. */
export function getIslandBoard(opts: { by: IslandSort; kingdomId?: number | null; take?: number }) {
  const order = opts.by === "likes" ? [{ likes: "desc" as const }, { prosperity: "desc" as const }] : [{ prosperity: "desc" as const }, { likes: "desc" as const }];
  const where = opts.kingdomId ? { player: { kingdomId: opts.kingdomId } } : {};
  return memo(`islands:${opts.by}:${opts.kingdomId ?? "all"}:${opts.take ?? 100}`, 5 * 60_000, async () => {
    const [rows, total] = await Promise.all([
      prisma.playerIsland.findMany({
        where,
        orderBy: order,
        take: opts.take ?? 100,
        include: { player: { select: { id: true, nickname: true, avatarUrl: true, kingdomId: true, power: true, alliance: { select: { id: true, tag: true } } } } },
      }),
      prisma.playerIsland.count({ where }),
    ]);
    return { rows, total };
  });
}
