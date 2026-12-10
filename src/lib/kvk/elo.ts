export const ELO_START = 1500;
export const ELO_K = 32;

export interface EloMatch {
  kingdomA: number;
  kingdomB: number;
  /** null = match non terminé, ignoré. */
  winner: number | null;
  playedAt: Date;
}

export interface EloRating {
  rating: number;
  games: number;
}

export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
}

/** Rejoue l'historique KvK dans l'ordre chronologique et renvoie l'Elo de chaque royaume. */
export function computeElo(matches: EloMatch[], k = ELO_K): Map<number, EloRating> {
  const ratings = new Map<number, EloRating>();
  const get = (id: number) => {
    let r = ratings.get(id);
    if (!r) {
      r = { rating: ELO_START, games: 0 };
      ratings.set(id, r);
    }
    return r;
  };

  const played = matches
    .filter((m) => m.winner !== null)
    .sort((a, b) => a.playedAt.getTime() - b.playedAt.getTime());

  for (const m of played) {
    const a = get(m.kingdomA);
    const b = get(m.kingdomB);
    const expA = expectedScore(a.rating, b.rating);
    const scoreA = m.winner === m.kingdomA ? 1 : 0;
    a.rating += k * (scoreA - expA);
    b.rating += k * (1 - scoreA - (1 - expA));
    a.games += 1;
    b.games += 1;
  }
  return ratings;
}
