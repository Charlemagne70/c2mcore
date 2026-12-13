import { describe, expect, it } from "vitest";
import fx from "./__fixtures__/kingdom-live.json";
import { readKingdomEvents, readTyrantGroup, readTyrantKingdom, readTyrantOverview, readWarPrep, sourceAvatar } from "./kingdom-live";

describe("readKingdomEvents", () => {
  it("lit les événements, leur classement et le seuil", () => {
    const r = readKingdomEvents(fx.kevents);
    expect(r.events).toHaveLength(2);
    expect(r.events[0]).toMatchObject({ name: "Officer Project", running: true });
    expect(r.events[1]).toMatchObject({ final: true, cutoff: { rank: 200, score: 48000 } });
    expect(r.events[1].entries[0]).toMatchObject({ rank: 1 });
    expect(r.upcoming.map((u) => u.name)).toContain("Strongest Governor");
  });
  it("tolère une réponse vide", () => {
    expect(readKingdomEvents(null)).toEqual({ events: [], upcoming: [] });
  });
});

describe("readWarPrep", () => {
  it("lit la course de préparation", () => {
    const p = readWarPrep(fx.kprep)!;
    expect(p).toMatchObject({ kid: 265, opponent: 266, season: 24, winner: 266, totals: { kid: 4830688649, opponent: 6165227453 } });
    expect(p.days.map((d) => d.stage)).toEqual([1, 2, 3, 4, 5]);
    expect(p.history[0].season).toBe(24);
    expect(p.board?.entries[0]).toMatchObject({ rank: 1, playerId: "24996427" });
  });
  it("renvoie null sans royaume", () => {
    expect(readWarPrep({})).toBeNull();
  });
});

describe("Tyrant", () => {
  it("lit la vue d'ensemble", () => {
    const o = readTyrantOverview(fx.tyrant);
    expect(o.phase?.label).toBe("Annonce");
    expect(o.divisions).toHaveLength(4);
    expect(o.schedule[0].startAt).toBeLessThanOrEqual(o.schedule.at(-1)!.startAt!);
  });
  it("lit une division et son Hall", () => {
    const g = readTyrantGroup(fx.tgroup)!;
    expect(g.division).toMatchObject({ groupId: 4, kidMin: 236, kidMax: 295 });
    expect(g.hall[0].hallSeason).toBeGreaterThanOrEqual(g.hall.at(-1)!.hallSeason!);
    expect(g.kingdoms[0]).toMatchObject({ kid: 236 });
  });
  it("lit la division d'un royaume", () => {
    expect(readTyrantKingdom(fx.tkingdom)).toMatchObject({ kid: 265, groupId: 4, tyrant: { name: "Waters", kingdomId: 240 } });
  });
  it("complète les avatars relatifs", () => {
    expect(sourceAvatar("/avatars/abc.png")).toBe("https://jeabslist.com/avatars/abc.png");
    expect(sourceAvatar("")).toBeNull();
  });
});
