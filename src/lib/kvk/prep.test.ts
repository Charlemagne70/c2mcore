import { describe, expect, it } from "vitest";
import { allocate, ITEMS, MILESTONES, prepDays } from "./prep";

describe("barème", () => {
  it("clés uniques", () => {
    expect(new Set(ITEMS.map((i) => i.key)).size).toBe(ITEMS.length);
  });
});

describe("allocate", () => {
  it("place les objets d'un seul jour au bon jour", () => {
    const a = allocate({ troopT10: 1000, govGearScore: 100 });
    expect(a.totals[4]).toBe(60_000);
    expect(a.totals[5]).toBe(3_600);
  });

  it("répartit les accélérateurs pour franchir des paliers", () => {
    // 100 h = 180 000 pts : de quoi franchir le 1er palier des 3 jours
    const a = allocate({ speedGeneral: 100 });
    expect(a.grandTotal).toBeCloseTo(180_000);
    expect(a.reached[1]).toBeGreaterThanOrEqual(1);
    expect(a.reached[2]).toBeGreaterThanOrEqual(1);
    expect(a.reached[5]).toBeGreaterThanOrEqual(1);
  });

  it("n'utilise jamais plus que l'inventaire", () => {
    const inv = { mithril: 3, widget: 20, mythicShard: 50, roulette: 10, advTaming: 5 };
    const a = allocate(inv);
    for (const [key, qty] of Object.entries(inv)) {
      const used = Object.values(a.plan).flat().filter((r) => r.key === key).reduce((s, r) => s + r.qty, 0);
      expect(used).toBeCloseTo(qty);
    }
  });

  it("respecte les valeurs modifiées", () => {
    expect(allocate({ troopT11: 10 }, { troopT11: 100 }).totals[4]).toBe(1000);
  });

  it("paliers cohérents", () => {
    for (const m of Object.values(MILESTONES)) expect(m[0] < m[1] && m[1] < m[2]).toBe(true);
  });
});

describe("prepDays", () => {
  it("5 jours avant la bataille", () => {
    const d = prepDays(new Date("2027-01-02T10:00:00Z"));
    expect(d[0].start.toISOString()).toBe("2026-12-28T00:00:00.000Z");
    expect(d[4].end.toISOString()).toBe("2027-01-02T00:00:00.000Z");
  });
});
