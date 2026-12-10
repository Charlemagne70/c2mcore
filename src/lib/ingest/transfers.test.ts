import { describe, expect, it } from "vitest";
import { detectTransfer, transfersFromHistory } from "./transfers";

const d = (s: string) => new Date(s);

describe("detectTransfer", () => {
  it("détecte un changement de royaume", () => {
    expect(
      detectTransfer({ kingdomId: 10, capturedAt: d("2026-01-01") }, { kingdomId: 20, capturedAt: d("2026-01-02") }),
    ).toEqual({ fromKingdomId: 10, toKingdomId: 20, detectedAt: d("2026-01-02") });
  });
  it("ignore premier passage, même royaume, observation en retard", () => {
    expect(detectTransfer(null, { kingdomId: 1, capturedAt: d("2026-01-01") })).toBeNull();
    expect(
      detectTransfer({ kingdomId: 1, capturedAt: d("2026-01-01") }, { kingdomId: 1, capturedAt: d("2026-01-02") }),
    ).toBeNull();
    expect(
      detectTransfer({ kingdomId: 1, capturedAt: d("2026-01-05") }, { kingdomId: 2, capturedAt: d("2026-01-02") }),
    ).toBeNull();
  });
});

describe("transfersFromHistory", () => {
  it("reconstruit les allers-retours dans l'ordre", () => {
    const t = transfersFromHistory([
      { kingdomId: 2, capturedAt: d("2026-02-01") },
      { kingdomId: 1, capturedAt: d("2026-01-01") },
      { kingdomId: 1, capturedAt: d("2026-03-01") },
    ]);
    expect(t.map((x) => [x.fromKingdomId, x.toKingdomId])).toEqual([
      [1, 2],
      [2, 1],
    ]);
  });
});
