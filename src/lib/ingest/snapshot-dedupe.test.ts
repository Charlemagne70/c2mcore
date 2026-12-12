import { describe, expect, it } from "vitest";
import { isSnapshotDuplicate } from "./ingest";

const last = { capturedAt: new Date("2026-12-12T00:10:00Z"), source: "MIGHTPULSE" as const, kingdomId: 265, nickname: "Charlemagne7z", power: 536875011n, kills: 10n, allianceId: "a1" };
const next = (o: Partial<Parameters<typeof isSnapshotDuplicate>[1]> = {}) => ({ capturedAt: new Date("2026-12-12T00:40:00Z"), source: "MIGHTPULSE" as const, kingdomId: 265, nickname: "Charlemagne7z", power: 536875011n, kills: 10n, allianceId: "a1", ...o });

describe("isSnapshotDuplicate", () => {
  it("écarte un relevé identique pris peu après (synchro relancée)", () => {
    expect(isSnapshotDuplicate(last, next())).toBe(true);
    expect(isSnapshotDuplicate(last, next({ power: undefined }))).toBe(true);
  });
  it("garde un relevé dès qu'une valeur change", () => {
    expect(isSnapshotDuplicate(last, next({ power: 536875012n }))).toBe(false);
    expect(isSnapshotDuplicate(last, next({ kingdomId: 266 }))).toBe(false);
    expect(isSnapshotDuplicate(last, next({ nickname: "Autre" }))).toBe(false);
    expect(isSnapshotDuplicate(last, next({ allianceId: null }))).toBe(false);
  });
  it("garde un relevé quotidien, d'une autre source ou plus ancien", () => {
    expect(isSnapshotDuplicate(last, next({ capturedAt: new Date("2026-12-12T21:00:00Z") }))).toBe(false);
    expect(isSnapshotDuplicate(last, next({ source: "JEABSLIST" }))).toBe(false);
    expect(isSnapshotDuplicate(last, next({ capturedAt: new Date("2026-12-11T23:00:00Z") }))).toBe(false);
    expect(isSnapshotDuplicate(null, next())).toBe(false);
  });
});
