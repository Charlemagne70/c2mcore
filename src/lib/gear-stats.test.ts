import { describe, expect, it } from "vitest";
import { charmStat, govGearStats, govPieceStat, pct } from "./gear-stats";

describe("statistiques d'équipement", () => {
  it("suit la table du gouverneur et des talismans", () => {
    expect(govPieceStat(1)).toBe(9.35);
    expect(govPieceStat(35)).toBe(107.5);
    expect(govPieceStat(58)).toBe(171);
    expect(govPieceStat(99)).toBe(171);
    expect(charmStat(9)).toBe(45);
    expect(charmStat(22)).toBe(99);
  });
  it("totalise par troupe avec talismans et bonus d'ensemble", () => {
    const s = govGearStats([
      { slot: "Helmet", level: 35, charms: [209, 209, 208] },
      { slot: "Charm", level: 35, charms: [209, 208, 208] },
      { slot: "Chest", level: 35, charms: [111, 110, 110] },
      { slot: "Legs", level: 35, charms: [110, 110, 110] },
      { slot: "Accessory", level: 35, charms: [310, 310, 310] },
      { slot: "Weapon", level: 36, charms: [310, 310, 0] },
    ]);
    expect(s.byTroop.Cavalerie.attackDefense).toBe(215);
    expect(s.byTroop.Archers.attackDefense).toBe(217.5);
    expect(s.byTroop.Cavalerie.charms).toBe(45 + 45 + 40 + 45 + 40 + 40);
    expect(s.byTroop.Archers.charms).toBe(250);
    expect(s.setDefense).toBe(14);
    expect(s.setAttack).toBe(14);
    expect(govGearStats([{ slot: "Helmet", level: 58, charms: [] }]).setAttack).toBe(0);
    expect(pct(107.5)).toBe("+107,5 %");
  });
});
