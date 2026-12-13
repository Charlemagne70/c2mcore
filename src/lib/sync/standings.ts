/**
 * Positions d'un joueur sur tous les classements du jeu (get_player_standings) :
 * rang dans le royaume, valeur même hors top 100, et rang mondial. Lu au plus
 * une fois par 24 h par fiche ouverte (données stockées de la source : 1 requête).
 */
import { prisma } from "@/lib/db";
import { BOARDS } from "@/lib/boards";
import { recordRanks } from "@/lib/ingest/ingest";
import { JeabslistError, type JeabslistClient } from "@/lib/sources/jeabslist";

export interface JlStanding {
  board_type: number;
  kingdom?: number | null;
  rank?: number | null;
  score?: number | null;
  global_rank?: number | null;
  global_total?: number | null;
}

export const STANDINGS_STALE_MS = 24 * 3600_000;

/** Classements numériques dont la valeur peut être reprise telle quelle (pas d'étage « 75-9 » ni de héros). */
const NUMERIC = new Set([
  "personal_power", "kills", "troop_power", "hero_total", "hero_no_equip", "hero_equip", "research_power",
  "master_power", "gov_charm", "gov_gear", "building_power", "pet_power", "migrant_score",
]);
const BY_TYPE = new Map(BOARDS.map((b) => [b.type, b.key]));

const posInt = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);

export async function saveStandings(playerId: string, kingdomId: number, standings: JlStanding[], at = new Date()) {
  const rows = standings.flatMap((s) => {
    const board = BY_TYPE.get(s.board_type);
    if (!board || (s.kingdom != null && s.kingdom !== kingdomId)) return [];
    return [{ board, s }];
  });
  // Valeurs et rang dans le royaume (le rang n'est gardé que dans le top 100, comme les classements du jeu).
  const values = rows.filter(({ board, s }) => NUMERIC.has(board) && typeof s.score === "number" && s.score >= 0);
  await recordRanks(
    values.map(({ board, s }) => {
      const rank = posInt(s.rank);
      return { playerId, kingdomId, board, rank: rank && rank <= 100 ? rank : null, score: BigInt(Math.round(s.score!)) };
    }),
    at,
  );
  // Rangs mondiaux : sur toutes les lignes connues du joueur.
  for (const { board, s } of rows) {
    const globalRank = posInt(s.global_rank);
    if (!globalRank) continue;
    await prisma.playerRank.updateMany({ where: { playerId, board, kingdomId }, data: { globalRank, globalTotal: posInt(s.global_total) } });
  }
  await prisma.player.updateMany({ where: { id: playerId }, data: { standingsAt: at } });
  return rows.length;
}

const inflight = new Map<string, Promise<boolean>>();

/** Relit les positions d'une fiche si elles ont plus de 24 h. Renvoie true si elles ont été relues. */
export async function ensureStandings(client: JeabslistClient | null, id: string, opts: { staleMs?: number } = {}): Promise<boolean> {
  if (!client) return false;
  const p = await prisma.player.findUnique({ where: { id }, select: { kingdomId: true, standingsAt: true } });
  if (!p || (p.standingsAt && Date.now() - p.standingsAt.getTime() < (opts.staleMs ?? STANDINGS_STALE_MS))) return false;
  let job = inflight.get(id);
  if (!job) {
    job = (async () => {
      try {
        const res = await client.call<{ kingdom?: number; standings?: JlStanding[] }>("get_player_standings", { id, cached: true }, "on-demand");
        await saveStandings(id, res.kingdom ?? p.kingdomId, res.standings ?? []);
        return true;
      } catch (e) {
        if (e instanceof JeabslistError && e.code === "not_found") await prisma.player.updateMany({ where: { id }, data: { standingsAt: new Date() } });
        else if (!(e instanceof JeabslistError)) console.error("[standings]", id, e);
        return false;
      }
    })().finally(() => inflight.delete(id));
    inflight.set(id, job);
  }
  return job;
}
