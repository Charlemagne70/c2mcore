import { describe, expect, it } from "vitest";
import { battleLabel, buildSimRequest, readCatalog, readSimResult, simInput } from "./battle-sim";

const side = (counts: number[]) => ({
  troops: (["infantry", "cavalry", "archer"] as const).map((type, i) => ({ type, tier: 10, tg: 3, count: counts[i] })),
  heroes: ["Amadeus", "Helga", "Amadeus"],
  bonus: null,
});

describe("battle sim", () => {
  it("traduit les types de combat", () => {
    expect(battleLabel("city")).toBe("Attaque de ville");
    expect(battleLabel("tower_war")).toBe("Tour · saison de guerre");
    expect(battleLabel("unknown_x", "Fallback")).toBe("Fallback");
  });
  it("construit la requête sans troupes vides ni héros en double", () => {
    const input = simInput.parse({ battle: "city", attacker: side([100, 0, 50]), defender: { ...side([10, 10, 10]), bonus: { infantry: { attack: 1, defense: 2, lethality: 3, health: 4 }, cavalry: { attack: 0, defense: 0, lethality: 0, health: 0 }, archer: { attack: 0, defense: 0, lethality: 0, health: 0 } } } });
    const r = buildSimRequest(input, true);
    expect(r).toMatchObject({ battle: "city", runs: 100, rally: true });
    expect(r.attacker.troops.map((t) => t.type)).toEqual(["infantry", "archer"]);
    expect(r.attacker.heroes).toEqual(["Amadeus", "Helga"]);
    expect(r.attacker).not.toHaveProperty("bonus");
    expect(r.defender.bonus).toMatchObject({ mode: "manual", final: { infantry: { attack: 1 } } });
  });
  it("refuse une saisie hors limites", () => {
    expect(simInput.safeParse({ battle: "city", attacker: side([1e9, 0, 0]), defender: side([1, 1, 1]) }).success).toBe(false);
  });
  it("lit le catalogue", () => {
    const c = readCatalog({ battles: [{ key: "fort_1", label: "Fort, level 1", kind: "rally" }], heroes: [{ name: "Theia", troop: "archer", rarity: "mythic", generation: 9 }, { name: "Forrest", troop: "infantry", generation: 1 }], troops: { tiers: { min: 1, max: 11 }, tg: { min: 0, max: 10 } } });
    expect(c.battles[0]).toEqual({ key: "fort_1", label: "Fort niveau 1", rally: true });
    expect(c.heroes.map((h) => h.name)).toEqual(["Theia", "Forrest"]);
  });
  it("lit un résultat", () => {
    const r = readSimResult({
      winner: "attacker", win_chance: { attacker: 100, defender: 0, draw: 0 },
      runs: { count: 100, rounds: { min: 14, median: 17, max: 21 }, attacker_lost: { p10: 143836, median: 178982, p90: 221442 } },
      expected: { rounds: 17, attacker: { troops: 500000, lost: 169964, survivors: 330036, kills: 175000, by_type: { infantry: { troops: 200000, lost: 169964, survivors: 30036, kills: 13274 } } }, defender: { troops: 500000, lost: 500000, survivors: 0 } },
      notes: ["x"],
    });
    expect(r).toMatchObject({ winner: "attacker", runs: 100, rounds: { median: 17 }, attacker: { lost: 169964, lostRange: { median: 178982 } }, notes: ["x"] });
    expect(r.attacker.byType).toHaveLength(1);
    expect(r.defender.lostRange).toBeNull();
  });
});
