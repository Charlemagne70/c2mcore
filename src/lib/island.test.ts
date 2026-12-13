import { describe, expect, it } from "vitest";
import { bonusGroup, bonusLabel, formatBonus, readBonuses } from "./island";

describe("îles", () => {
  it("traduit et classe les bonus", () => {
    expect(bonusLabel({ id: 10113, name: "Squads' Attack" })).toBe("Attaque des troupes");
    expect(bonusLabel({ id: 99999, name: "New Thing" })).toBe("New Thing");
    expect(bonusGroup(10419)).toBe("gather");
    expect(bonusGroup(99999)).toBe("other");
  });
  it("formate les valeurs", () => {
    expect(formatBonus({ value: 1250, percent: true })).toBe("+12,5 %");
    expect(formatBonus({ value: 9800, percent: true })).toBe("+98 %");
    expect(formatBonus({ value: 5000, percent: false }).replace(/\s/g, " ")).toBe("+5 000");
  });
  it("lit le JSON stocké en ignorant le reste", () => {
    const b = readBonuses([{ id: 10506, value: 5000, percent: false }, { id: 10101, value: 1250, percent: true, name: "x" }, { id: "a" }, null]);
    expect(b.map((x) => x.id)).toEqual([10101, 10506]);
    expect(readBonuses("nope")).toEqual([]);
  });
});
