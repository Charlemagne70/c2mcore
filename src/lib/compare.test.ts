import { describe, expect, it } from "vitest";
import { compareMetrics, scoreboard } from "./compare";

type P = { power: number; deaths: number | null };
const metrics = [
  { key: "power", label: "Puissance", get: (p: P) => p.power },
  { key: "deaths", label: "Morts", get: (p: P) => p.deaths, lowerIsBetter: true },
];

describe("compareMetrics", () => {
  it("désigne le meilleur selon le sens de la métrique", () => {
    const rows = compareMetrics<P>({ power: 300, deaths: 10 }, { power: 100, deaths: 5 }, metrics);
    expect(rows[0]).toMatchObject({ leader: "a", diff: 200, shareA: 0.75 });
    expect(rows[1].leader).toBe("b");
    expect(scoreboard(rows)).toEqual({ a: 1, b: 1 });
  });
  it("laisse vide une métrique inconnue", () => {
    const rows = compareMetrics<P>({ power: 1, deaths: null }, { power: 1, deaths: 2 }, metrics);
    expect(rows[0].leader).toBe("tie");
    expect(rows[1].leader).toBeNull();
  });
});
