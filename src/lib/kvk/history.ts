/** Une affiche KvK passée, réduite à ce qu'il faut pour les bilans. */
export interface PastMatch {
  season: number;
  a: number;
  b: number;
  winner: number | null;
  prepWinner: number | null;
  outcome: string | null;
  scoreA: number | null;
  scoreB: number | null;
}

export type Verdict = "conquest" | "repelled" | "defended" | "conquered";

/** Ce que le match a été pour `kid` : conquête, assaut repoussé, défense réussie ou royaume conquis. */
export function verdictFor(m: PastMatch, kid: number): Verdict | null {
  if (m.winner == null || m.prepWinner == null) return null;
  const attacker = m.prepWinner === kid;
  const won = m.winner === kid;
  return attacker ? (won ? "conquest" : "repelled") : won ? "defended" : "conquered";
}

/** Série en cours : nombre de victoires (positif) ou de défaites (négatif) consécutives les plus récentes. */
export function currentStreak(results: boolean[]): number {
  if (results.length === 0) return 0;
  const last = results[results.length - 1];
  let n = 0;
  for (let i = results.length - 1; i >= 0 && results[i] === last; i--) n++;
  return last ? n : -n;
}

export interface KingdomRecord {
  id: number;
  games: number;
  wins: number;
  conquests: number;
  defenses: number;
  streak: number;
  /** Plus longue série de victoires. */
  best: number;
}

/** Bilans par royaume, en parcourant les saisons dans l'ordre. */
export function records(matches: PastMatch[]): Map<number, KingdomRecord> {
  const results = new Map<number, boolean[]>();
  const out = new Map<number, KingdomRecord>();
  for (const m of [...matches].sort((x, y) => x.season - y.season)) {
    if (m.winner == null) continue;
    for (const k of [m.a, m.b]) {
      const r = out.get(k) ?? { id: k, games: 0, wins: 0, conquests: 0, defenses: 0, streak: 0, best: 0 };
      const v = verdictFor(m, k);
      r.games++;
      if (m.winner === k) r.wins++;
      if (v === "conquest") r.conquests++;
      if (v === "defended") r.defenses++;
      out.set(k, r);
      const list = results.get(k) ?? [];
      list.push(m.winner === k);
      results.set(k, list);
    }
  }
  for (const [k, list] of results) {
    const r = out.get(k)!;
    r.streak = currentStreak(list);
    let run = 0;
    for (const w of list) {
      run = w ? run + 1 : 0;
      r.best = Math.max(r.best, run);
    }
  }
  return out;
}

export interface SeasonSummary {
  season: number;
  matches: number;
  /** Part des batailles où le gagnant de la préparation conquiert. */
  conquestRate: number | null;
}

export function seasonSummaries(matches: PastMatch[]): SeasonSummary[] {
  const by = new Map<number, { n: number; decided: number; conq: number }>();
  for (const m of matches) {
    const s = by.get(m.season) ?? { n: 0, decided: 0, conq: 0 };
    s.n++;
    if (m.prepWinner != null && m.winner != null) {
      s.decided++;
      if (m.winner === m.prepWinner) s.conq++;
    }
    by.set(m.season, s);
  }
  return [...by.entries()]
    .sort((x, y) => x[0] - y[0])
    .map(([season, s]) => ({ season, matches: s.n, conquestRate: s.decided ? s.conq / s.decided : null }));
}

/** Faits marquants d'une saison : préparation la plus écrasante, la plus serrée, plus gros total. */
export function seasonHighlights(matches: PastMatch[]) {
  const scored = matches.filter((m) => m.scoreA != null && m.scoreB != null && m.scoreA + m.scoreB > 0);
  const share = (m: PastMatch) => Math.max(m.scoreA!, m.scoreB!) / (m.scoreA! + m.scoreB!);
  const pick = <T,>(xs: T[], f: (x: T) => number) => xs.reduce<T | null>((best, x) => (best == null || f(x) > f(best) ? x : best), null);
  return {
    crushing: pick(scored, share),
    closest: pick(scored, (m) => -share(m)),
    biggest: pick(scored, (m) => m.scoreA! + m.scoreB!),
    share,
  };
}
