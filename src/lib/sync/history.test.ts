import { describe, expect, it } from "vitest";
import { fromJeabslist, fromMightPulse } from "./events";
import { battleDateFor, mirrorOutcome, seasonNumberFor } from "./history";

// Référence réelle : saison 25, bataille le 02/01/2027 10:00 UTC (pronostic Jeabslist).
const anchor = { number: 25, battleAt: new Date(1798884000 * 1000) };

describe("seasonNumberFor", () => {
  it("numérote les batailles réelles du royaume 265 (cycles de 27-28 jours)", () => {
    expect(seasonNumberFor(new Date("2026-12-05T17:00:00Z"), anchor)).toBe(24);
    expect(seasonNumberFor(new Date("2026-11-07T14:33:57Z"), anchor)).toBe(23);
    expect(seasonNumberFor(new Date("2026-01-03T12:00:00Z"), anchor)).toBe(12);
    expect(seasonNumberFor(new Date("2025-08-16T12:00:00Z"), anchor)).toBe(7);
  });
  it("estime la date d'une saison", () => {
    expect(seasonNumberFor(battleDateFor(10, anchor), anchor)).toBe(10);
  });
});

describe("mirrorOutcome", () => {
  it("donne l'issue vue de l'adversaire", () => {
    expect(mirrorOutcome("conquered")).toBe("lost");
    expect(mirrorOutcome("lost")).toBe("conquered");
    expect(mirrorOutcome("defended")).toBe("repelled");
    expect(mirrorOutcome("repelled")).toBe("defended");
    expect(mirrorOutcome(null)).toBeNull();
  });
});

describe("calendriers", () => {
  it("MightPulse : catégories et horodatages", () => {
    const ev = fromMightPulse({ ok: true, kid: 1, categories: [{ name: "Events", events: [{ name: "Hero Rally", begin_ts: 1759017600, end_ts: 1760227199 }] }] });
    expect(ev).toEqual([{ name: "Hero Rally", category: "Events", beginAt: new Date(1759017600000), endAt: new Date(1760227199000) }]);
  });
  it("Jeabslist : sections nommées", () => {
    const ev = fromJeabslist({ sections: [{ key: "hub-43", name: "Buccaneer Bounty" }], activities: [{ id: 1, name: "Harbor Drill", section: "hub-43", begin_ts: 1796947200, end_ts: 1797552000 }] });
    expect(ev[0]).toMatchObject({ name: "Harbor Drill", category: "Buccaneer Bounty" });
  });
});
