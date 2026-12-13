import { describe, expect, it } from "vitest";
import { compactPrep, readBattleRecord, readEventRuns, readPrep, tierLabel } from "./player-events";

const prepRaw = {
  player_id: "1",
  rating: { rating: 48.2, tier: "bronze", next_tier: "silver", to_next: 3.8, seasons: 3, provisional: false, missed: 1, kingdom: { kid: 265, rank: 121, of: 168 }, alliance: { id: 1, abbr: "LUV", rank: 27, of: 39 }, top_pct: 64.6, badges: ["all_days"] },
  seasons: [
    { season: 23, kid: 111, perf: 10, tier: "bronze", missed: true },
    { season: 24, kid: 265, opp_kid: 266, perf: 59.9, tier: "silver", missed: false, points: 30242460, kingdom_rank: 31, kingdom_rows: 83, days: 5, days_captured: 5 },
  ],
  side_rules: [{ event_id: 1 }],
  scores: [
    { season: 24, opponent_kid: 266, rtype: 2, day: 2, rank: 95, score: 6696850 },
    { season: 24, opponent_kid: 266, rtype: 1, day: 1, rank: 83, score: 7483563 },
    { season: 24, opponent_kid: 266, rtype: 11, day: 0, rank: 79, score: 30242460 },
  ],
};

describe("readPrep", () => {
  it("lit la note et les saisons, de la plus récente à la plus ancienne", () => {
    const p = readPrep(prepRaw);
    expect(p.rating).toMatchObject({ rating: 48.2, tier: "bronze", kingdom: { rank: 121, of: 168 }, alliance: { abbr: "LUV", rank: 27 }, badges: ["all_days"] });
    expect(p.seasons.map((s) => s.season)).toEqual([24, 23]);
    expect(p.seasons[0]).toMatchObject({ oppKid: 266, kingdomRank: 31, overall: { rank: 79 }, daily: [{ day: 1, rank: 83 }, { day: 2, rank: 95 }] });
    expect(p.seasons[1]).toMatchObject({ missed: true, overall: null, daily: [] });
  });
  it("tolère une réponse vide ou invalide", () => {
    expect(readPrep(null)).toEqual({ rating: null, seasons: [] });
    expect(readPrep({ rating: { tier: "gold" }, seasons: "x" })).toEqual({ rating: null, seasons: [] });
  });
  it("retire les règles communes en compactant", () => {
    expect(compactPrep(prepRaw)).not.toHaveProperty("side_rules");
  });
  it("traduit les paliers connus", () => {
    expect(tierLabel("silver")).toBe("Argent");
    expect(tierLabel("mythic")).toBe("Mythic");
  });
});

describe("readEventRuns", () => {
  it("regroupe les relevés quotidiens par édition", () => {
    const runs = readEventRuns([
      { event_id: 2400013, name: "Officer Project", start_ts: 1796774400, end_ts: 1796947200, snapshot_day: 1796774400, rank: 56, score: 854516 },
      { event_id: 2400013, name: "Officer Project", start_ts: 1796774400, end_ts: 1796947200, snapshot_day: 1796860800, rank: 15, score: 5215838 },
      { event_id: 2400012, name: "Armament Competition", start_ts: 1796947200, end_ts: 1797120000, snapshot_day: 1796947200, rank: 76, score: 59462 },
      { name: "sans id" },
    ]);
    expect(runs.map((r) => r.name)).toEqual(["Armament Competition", "Officer Project"]);
    expect(runs[1]).toMatchObject({ rank: 15, score: 5215838, bestRank: 15, days: 2 });
  });
});

describe("readBattleRecord", () => {
  it("ignore un bilan vide (seuls les kills connus)", () => {
    expect(readBattleRecord({ kills: 153379535, battle_victories: 0 })).toBeNull();
  });
  it("garde un bilan renseigné", () => {
    expect(readBattleRecord({ kills: 10, battle_victories: 3, foo: 1 })).toEqual({ kills: 10, battle_victories: 3 });
  });
});
