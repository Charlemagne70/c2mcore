import { describe, expect, it } from "vitest";
import { transfersFromHistory } from "@/lib/ingest/transfers";
import { historyPoints, renamesFromTimeline } from "./player-history";

// Extrait réel de get_player_history (joueur 21932762), du plus récent au plus ancien.
const entries = [
  { recorded_at: "2026-12-12T07:21:09Z", name: "Charlemagne7z", kingdom: 265, power: 619809135 },
  { recorded_at: "2026-09-01T10:00:00Z", name: "#111Charlemagne", kingdom: 265, power: 500000000 },
  { recorded_at: "2026-08-20T10:00:00Z", name: "#111Charlemagne", kingdom: 111, power: 480000000 },
  // Doublon réel de la source : même instant, ancien et nouveau pseudo.
  { recorded_at: "2026-08-20T10:00:00Z", name: "LoupJaune", kingdom: 111, power: 480000000 },
  { recorded_at: "2026-07-01T10:00:00Z", name: "LoupJaune", kingdom: 111 },
  { recorded_at: "pas une date", name: "X", kingdom: 1 },
  { recorded_at: "2026-06-12T04:26:01Z", name: "Charlemagne", kingdom: 111 },
];

describe("historique joueur", () => {
  const points = historyPoints(entries);

  it("trie les relevés valides du plus ancien au plus récent", () => {
    expect(points.map((p) => p.name)).toEqual(["Charlemagne", "LoupJaune", "#111Charlemagne", "#111Charlemagne", "Charlemagne7z"]);
  });

  it("retrouve les anciens pseudos", () => {
    expect(renamesFromTimeline(points).map((n) => `${n.oldName} -> ${n.newName}`)).toEqual([
      "Charlemagne -> LoupJaune",
      "LoupJaune -> #111Charlemagne",
      "#111Charlemagne -> Charlemagne7z",
    ]);
  });

  it("retrouve le transfert 111 -> 265", () => {
    const t = transfersFromHistory(points.map((p) => ({ kingdomId: p.kingdomId, capturedAt: p.at })));
    expect(t).toEqual([{ fromKingdomId: 111, toKingdomId: 265, detectedAt: new Date("2026-09-01T10:00:00Z") }]);
  });
});
