import { describe, expect, it } from "vitest";
import { parsePower } from "@/components/transfer-check";
import { groupOf, tierLabel } from "./transfer-hub";

describe("transferts", () => {
  it("lit la puissance saisie", () => {
    expect(parsePower("620")).toBe(620e6);
    expect(parsePower("620M")).toBe(620e6);
    expect(parsePower("1,2G")).toBe(1.2e9);
    expect(parsePower("1.5b")).toBe(1.5e9);
    expect(parsePower("abc")).toBeNull();
  });
  it("trouve le groupe d'un royaume", () => {
    const groups = [{ group: 1, minKingdom: 1, maxKingdom: 417, kingdoms: 417, transfers: null, capOrdinary: 715e6, capLeading: 320e6, tier: "Gen8", rating: 2978963 }];
    expect(groupOf(groups, 265)?.group).toBe(1);
    expect(groupOf(groups, 500)).toBeNull();
  });
  it("traduit les paliers", () => {
    expect(tierLabel("Gen8")).toBe("Héros génération 8");
    expect(tierLabel("TG5")).toBe("Or vrai 5");
    expect(tierLabel("Inconnu")).toBe("Inconnu");
  });
});
