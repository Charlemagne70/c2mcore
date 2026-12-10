import { prisma } from "@/lib/db";
import { predictKvk } from "@/lib/kvk/predict";
import { getEloTable, getKingdomStrength } from "@/lib/queries";
import { MightPulseError, type MightPulseClient, type MpKvkScores } from "@/lib/sources/mightpulse";
import { SYNC } from "./client";

/**
 * KvK (compte Mighty requis) : récupère les affiches de la saison, fige notre
 * pronostic à la première apparition d'un match, puis met à jour les scores de
 * préparation. Sans Mighty, l'API répond 403 et on ne fait rien.
 *
 * Les affiches coûtent 1 requête ; les scores 1 par match (plus de 600 en
 * saison) : ils ne sont relevés que si `withScores`, et jamais sous la
 * réserve du jour gardée pour les consultations.
 */
export async function runKvk(client: MightPulseClient, opts: { withScores?: boolean } = {}, log: (m: string) => void = console.log) {
  let matchups;
  try {
    matchups = (await client.kvkMatchups()).data;
  } catch (e) {
    if (e instanceof MightPulseError && e.status === 403) {
      log("[kvk] clé sans Mighty : KvK désactivé");
      return { matches: 0, scored: 0 };
    }
    throw e;
  }

  const season = await prisma.kvkSeason.upsert({
    where: { number: matchups.season },
    create: { number: matchups.season, startsAt: new Date() },
    update: {},
  });
  const pairs = matchups.matchups ?? matchups.pairs ?? [];
  const elo = await getEloTable();
  let scored = 0;

  const seen = new Set<string>();
  let lowBudget = false;
  for (const pair of pairs) {
    const a = pair.kingdom;
    const b = pair.opponent;
    // Royaume sans adversaire cette saison (opponent null) : pas d'affiche.
    if (b == null || !Number.isInteger(a) || !Number.isInteger(b) || a <= 0 || b <= 0 || a === b) continue;
    // Chaque affiche apparaît une fois par royaume : on ne la traite qu'une fois.
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const kid of [a, b]) await prisma.kingdom.upsert({ where: { id: kid }, create: { id: kid }, update: {} });

    let match = await prisma.kvkMatch.findFirst({
      where: { seasonId: season.id, OR: [{ kingdomAId: a, kingdomBId: b }, { kingdomAId: b, kingdomBId: a }] },
    });
    if (!match) {
      const [sa, sb] = await Promise.all([getKingdomStrength(a, elo), getKingdomStrength(b, elo)]);
      const pred = sa && sb ? predictKvk(sa, sb) : null;
      match = await prisma.kvkMatch.create({
        data: {
          seasonId: season.id,
          kingdomAId: a,
          kingdomBId: b,
          predictedProbA: pred?.probA ?? null,
          predictedAt: pred ? new Date() : null,
        },
      });
    }

    if (!opts.withScores || lowBudget) continue;
    const remaining = client.lastRate?.remainingDay;
    if (remaining != null && remaining <= SYNC.onDemandReserve) {
      lowBudget = true;
      log("[kvk] quota proche de la réserve : scores interrompus");
      continue;
    }
    try {
      await saveScores(match.id, match.kingdomAId, (await client.kvkScores(match.kingdomAId)).data);
      scored++;
    } catch (e) {
      if (!(e instanceof MightPulseError && e.status === 404)) log(`[kvk] scores ${a}-${b} : ${(e as Error).message}`);
    }
  }
  log(`[kvk] saison ${matchups.season} : ${seen.size} affiches, ${scored} scores`);
  return { matches: seen.size, scored };
}

/** Enregistre les scores d'un match (totaux et jour par jour), dans le sens A/B du match. */
export async function saveScores(matchId: string, kingdomAId: number, data: MpKvkScores) {
  const flipped = data.kingdom !== kingdomAId;
  const days = (data.days ?? []).map((d) => ({
    day: d.day,
    name: d.name,
    status: d.status,
    a: Math.round(flipped ? d.opponent_score : d.kingdom_score),
    b: Math.round(flipped ? d.kingdom_score : d.opponent_score),
    end: d.end_ts,
  }));
  return prisma.kvkMatch.update({
    where: { id: matchId },
    data: {
      scoreA: BigInt(Math.round(flipped ? data.opponent_score : data.score)),
      scoreB: BigInt(Math.round(flipped ? data.score : data.opponent_score)),
      days,
      scoresUpdatedAt: new Date(),
    },
  });
}

const LIVE_MAX_AGE_MS = 10 * 60_000;
const liveInflight = new Map<string, Promise<unknown>>();

/**
 * Scores « en direct » : quand quelqu'un consulte un match, on relève ses
 * scores s'ils ont plus de 10 min (1 requête MightPulse), sans jamais
 * entamer la réserve du jour au-delà de 50 requêtes.
 */
export async function refreshMatchIfStale(match: { id: string; kingdomAId: number; scoresUpdatedAt: Date | null }, client: MightPulseClient | null) {
  if (!client) return;
  if (match.scoresUpdatedAt && Date.now() - match.scoresUpdatedAt.getTime() < LIVE_MAX_AGE_MS) return;
  const remaining = client.lastRate?.remainingDay;
  if (remaining != null && remaining <= 50) return;
  if (!liveInflight.has(match.id)) {
    liveInflight.set(
      match.id,
      client
        .kvkScores(match.kingdomAId)
        .then(({ data }) => saveScores(match.id, match.kingdomAId, data))
        .catch((e) => {
          if (!(e instanceof MightPulseError && (e.status === 404 || e.status === 403))) console.error("[kvk] direct", match.id, e);
        })
        .finally(() => liveInflight.delete(match.id)),
    );
  }
  await liveInflight.get(match.id);
}
