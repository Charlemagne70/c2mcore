import { prisma } from "@/lib/db";
import { predictKvk } from "@/lib/kvk/predict";
import { getEloTable, getKingdomStrength } from "@/lib/queries";
import { MightPulseError, type MightPulseClient } from "@/lib/sources/mightpulse";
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
    const [a, b] = [pair.kingdom, pair.opponent];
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
      const { data } = await client.kvkScores(match.kingdomAId);
      const flipped = data.kingdom !== match.kingdomAId;
      await prisma.kvkMatch.update({
        where: { id: match.id },
        data: {
          scoreA: BigInt(Math.round(flipped ? data.opponent_score : data.score)),
          scoreB: BigInt(Math.round(flipped ? data.score : data.opponent_score)),
        },
      });
      scored++;
    } catch (e) {
      if (!(e instanceof MightPulseError && e.status === 404)) log(`[kvk] scores ${a}-${b} : ${(e as Error).message}`);
    }
  }
  log(`[kvk] saison ${matchups.season} : ${seen.size} affiches, ${scored} scores`);
  return { matches: seen.size, scored };
}
