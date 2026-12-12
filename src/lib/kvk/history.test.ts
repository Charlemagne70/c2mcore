import { describe, expect, it } from "vitest";
import { currentStreak, records, seasonSummaries, verdictFor, type PastMatch } from "./history";

const m = (season: number, a: number, b: number, prepWinner: number, winner: number): PastMatch => ({ season, a, b, prepWinner, winner, outcome: null, scoreA: 1, scoreB: 1 });

describe("historique KvK", () => {
  it("qualifie le match pour chaque camp", () => {
    const x = m(24, 265, 266, 266, 265); // 266 attaque, 265 tient
    expect(verdictFor(x, 265)).toBe("defended");
    expect(verdictFor(x, 266)).toBe("repelled");
    const y = m(23, 1, 2, 1, 1);
    expect(verdictFor(y, 1)).toBe("conquest");
    expect(verdictFor(y, 2)).toBe("conquered");
  });
  it("compte les séries en cours", () => {
    expect(currentStreak([true, false, true, true])).toBe(2);
    expect(currentStreak([true, false, false])).toBe(-2);
    expect(currentStreak([])).toBe(0);
  });
  it("bâtit les bilans et la meilleure série dans l'ordre des saisons", () => {
    const r = records([m(3, 1, 2, 1, 1), m(1, 1, 3, 1, 1), m(2, 1, 4, 4, 4)]).get(1)!;
    expect(r).toMatchObject({ games: 3, wins: 2, conquests: 2, streak: 1, best: 1 });
  });
  it("calcule le taux de conquête par saison", () => {
    expect(seasonSummaries([m(5, 1, 2, 1, 1), m(5, 3, 4, 3, 4)])).toEqual([{ season: 5, matches: 2, conquestRate: 0.5 }]);
  });
});
