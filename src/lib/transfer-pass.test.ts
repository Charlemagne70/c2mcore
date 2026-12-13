import { describe, expect, it } from "vitest";
import { passesForRatio, transferPasses } from "./transfer-pass";

describe("passes de transfert", () => {
  it("suit les paliers du barème", () => {
    expect(passesForRatio(0)).toBe(1);
    expect(passesForRatio(4.9)).toBe(1);
    expect(passesForRatio(5)).toBe(2);
    expect(passesForRatio(45)).toBe(10);
    expect(passesForRatio(62)).toBe(16);
    expect(passesForRatio(70)).toBe(20);
    expect(passesForRatio(87.6)).toBe(35);
    expect(passesForRatio(100)).toBe(50);
    expect(passesForRatio(140)).toBe(50);
  });
  it("calcule depuis le score et la note du groupe", () => {
    expect(transferPasses(2_609_129, 2_978_963)?.passes).toBe(35);
    expect(transferPasses(1_849_227n, 2_978_963)?.passes).toBe(16);
    expect(transferPasses(null, 2_978_963)).toBeNull();
    expect(transferPasses(1000, null)).toBeNull();
  });
});
