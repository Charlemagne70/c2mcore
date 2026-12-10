import { describe, expect, it } from "vitest";
import { computeElo, expectedScore } from "./elo";
import { brierScore, powerProbability, predictKvk, projectPower } from "./predict";

describe("powerProbability", () => {
  it("donne 50 % à puissance égale", () => {
    expect(powerProbability(100, 100)).toBeCloseTo(0.5);
  });
  it("favorise le plus puissant, de façon symétrique", () => {
    const p = powerProbability(120, 100);
    expect(p).toBeGreaterThan(0.6);
    expect(p + powerProbability(100, 120)).toBeCloseTo(1);
  });
  it("gère les puissances nulles", () => {
    expect(powerProbability(0, 0)).toBe(0.5);
    expect(powerProbability(10, 0)).toBe(1);
  });
});

describe("projectPower", () => {
  it("projette la croissance hebdomadaire", () => {
    expect(projectPower(100, 0.1, 7)).toBeCloseTo(110);
    expect(projectPower(100, 0.1, 14)).toBeCloseTo(121);
  });
  it("borne une croissance aberrante", () => {
    expect(projectPower(100, 5, 7)).toBeCloseTo(150);
  });
});

describe("computeElo", () => {
  it("fait monter le vainqueur et descendre le perdant", () => {
    const r = computeElo([{ kingdomA: 1, kingdomB: 2, winner: 1, playedAt: new Date("2026-01-01") }]);
    expect(r.get(1)!.rating).toBeCloseTo(1516);
    expect(r.get(2)!.rating).toBeCloseTo(1484);
    expect(r.get(1)!.games).toBe(1);
  });
  it("ignore les matchs non terminés", () => {
    const r = computeElo([{ kingdomA: 1, kingdomB: 2, winner: null, playedAt: new Date() }]);
    expect(r.size).toBe(0);
  });
  it("expectedScore est symétrique", () => {
    expect(expectedScore(1600, 1400) + expectedScore(1400, 1600)).toBeCloseTo(1);
  });
});

describe("predictKvk", () => {
  it("utilise le top 100 quand les deux royaumes l'ont", () => {
    const p = predictKvk(
      { kingdomId: 1, totalPower: 100, top100Power: 80 },
      { kingdomId: 2, totalPower: 200, top100Power: 40 },
    );
    expect(p.basis).toBe("top100");
    expect(p.favorite).toBe(1);
  });
  it("sans historique, l'Elo ne pèse rien", () => {
    const p = predictKvk({ kingdomId: 1, totalPower: 110 }, { kingdomId: 2, totalPower: 100 });
    expect(p.eloWeight).toBe(0);
    expect(p.probA).toBeCloseTo(p.powerProbA);
  });
  it("l'historique KvK corrige la puissance brute", () => {
    const base = { totalPower: 100 };
    const p = predictKvk(
      { kingdomId: 1, ...base, elo: { rating: 1700, games: 10 } },
      { kingdomId: 2, ...base, elo: { rating: 1400, games: 10 } },
    );
    expect(p.eloWeight).toBeCloseTo(0.4);
    expect(p.probA).toBeGreaterThan(0.6);
  });
  it("match serré : pas de favori, confiance faible", () => {
    const p = predictKvk({ kingdomId: 1, totalPower: 100 }, { kingdomId: 2, totalPower: 100.5 });
    expect(p.favorite).toBeNull();
    expect(p.confidence).toBe("faible");
  });
});

describe("brierScore", () => {
  it("vaut 0 pour des prédictions parfaites", () => {
    expect(brierScore([{ predictedProbA: 1, aWon: true }])).toBe(0);
    expect(brierScore([])).toBeNull();
  });
});
