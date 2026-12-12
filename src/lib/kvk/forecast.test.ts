import { describe, expect, it } from "vitest";
import { forecastNextKvk, type ForecastKingdom } from "./forecast";

const DAY = 86_400_000;
const k = (id: number, top100: number, openedDay: number, elo: number | null = null): ForecastKingdom => ({
  id, top100, power: top100 * 2, opened: openedDay * DAY, pct: null, elo, games: elo ? 10 : 0,
});

describe("forecastNextKvk", () => {
  const me = k(1, 1000, 100);
  const all = [me, k(2, 1000, 102), k(3, 2000, 100), k(4, 500, 100), k(5, 1000, 200)];

  it("ne garde que les royaumes d'âge proche", () => {
    const f = forecastNextKvk(me, all)!;
    expect(f.pool).toBe(3);
    expect(f.candidates.map((c) => c.id)).not.toContain(5);
  });

  it("met en tête le candidat le plus semblable", () => {
    const f = forecastNextKvk(me, all)!;
    expect(f.candidates[0].id).toBe(2);
    expect(f.candidates.reduce((s, c) => s + c.weight, 0)).toBeCloseTo(1);
  });

  it("calcule une chance moyenne et un rang dans la tranche", () => {
    const f = forecastNextKvk(me, all)!;
    expect(f.expectedWin).toBeGreaterThan(0.3);
    expect(f.expectedWin).toBeLessThan(0.7);
    expect(f.rankInPool).toBe(2);
    expect(f.beatShare).toBeCloseTo(1 / 3);
    expect(f.field).toHaveLength(3);
  });

  it("renvoie null sans mesure", () => {
    expect(forecastNextKvk({ ...me, top100: null }, all)).toBeNull();
  });
});
