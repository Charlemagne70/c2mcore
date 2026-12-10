import { describe, expect, it } from "vitest";
import { playerObservation } from "@/lib/ingest/schema";
import { parseToolReply } from "./jeabslist";
import { jlFindKvkWinner, jlKingdomStat, jlPlayerToObservation } from "./jeabslist-map";

// Formes réelles observées sur jeabslist.com (champs raccourcis).
const player = {
  id: "122168213",
  name: "K54 O'Hooligan",
  avatar_url: "https://jeabslist.com/assets/preset_avatars/1010.png",
  kingdom: 54,
  town_hall_level: 65,
  power: 352687940,
  kills: 3966325,
  alliance: { id: 6300041, abbr: "duM", name: "TheJousters" },
  updated_at: "2026-12-10T00:25:52Z",
};

describe("jlPlayerToObservation", () => {
  it("convertit une fiche joueur complète", () => {
    const obs = jlPlayerToObservation(player)!;
    expect(playerObservation.safeParse(obs).success).toBe(true);
    expect(obs).toMatchObject({ playerId: "122168213", kingdomId: 54, castleLevel: 65, power: 352687940, kills: 3966325, alliance: { tag: "duM", name: "TheJousters" } });
    expect(obs.capturedAt).toEqual(new Date("2026-12-10T00:25:52Z"));
  });

  it("complète le nom d'alliance d'une ligne de classement", () => {
    const row = { id: "12408922", name: "Bebe", power: 1294921090, town_hall_level: 70, alliance_abbr: "WOW" };
    const obs = jlPlayerToObservation(row, { kingdomId: 8, alliances: new Map([["WOW", "WingsOfWin"]]) })!;
    expect(obs.kingdomId).toBe(8);
    expect(obs.alliance).toEqual({ tag: "WOW", name: "WingsOfWin" });
  });

  it("n'efface pas l'alliance quand elle est inconnue, rejette les ID invalides", () => {
    expect(jlPlayerToObservation({ id: "1", name: "x", kingdom: 3 })!.alliance).toBeUndefined();
    expect(jlPlayerToObservation({ id: "abc", name: "x", kingdom: 3 })).toBeNull();
    expect(jlPlayerToObservation({ id: "1", name: "x" })).toBeNull();
  });
});

describe("jlKingdomStat", () => {
  it("lit le total d'une statistique", () => {
    const k = { kid: 8, stats: [{ key: "power", total: 61940672427 }, { key: "kills", total: 5469999516 }] };
    expect(jlKingdomStat(k, "power")).toBe(61940672427);
    expect(jlKingdomStat(k, "nope")).toBeNull();
  });
});

describe("jlFindKvkWinner", () => {
  const record = {
    kingdom_id: 265,
    matches: [
      { ts: 1796490000, date: "2026-12-05T17:00:00Z", opponent_kingdom_id: 266, decided: true, battle_winner: 265, prep_winner: 266 },
      { ts: 1794062037, date: "2026-11-07T14:33:57Z", opponent_kingdom_id: 370, decided: true, battle_winner: 265 },
    ],
  };
  it("trouve le vainqueur de bataille près du début de saison", () => {
    expect(jlFindKvkWinner(record, 266, new Date("2026-11-30T00:00:00Z"))).toBe(265);
  });
  it("ignore un autre adversaire ou une autre période", () => {
    expect(jlFindKvkWinner(record, 999, new Date("2026-11-30T00:00:00Z"))).toBeNull();
    expect(jlFindKvkWinner(record, 266, new Date("2026-06-01T00:00:00Z"))).toBeNull();
  });
});

describe("parseToolReply", () => {
  it("lit structuredContent, le texte JSON et le flux SSE", () => {
    expect(parseToolReply('{"jsonrpc":"2.0","id":1,"result":{"structuredContent":{"a":1}}}')).toEqual({ a: 1 });
    expect(parseToolReply('{"result":{"content":[{"type":"text","text":"{\\"b\\":2}"}]}}')).toEqual({ b: 2 });
    expect(parseToolReply('event: message\ndata: {"result":{"structuredContent":{"c":3}}}\n\n')).toEqual({ c: 3 });
  });
  it("signale « introuvable » et les erreurs", () => {
    expect(() => parseToolReply('{"result":{"isError":true,"content":[{"type":"text","text":"player not found"}]}}')).toThrow(
      expect.objectContaining({ code: "not_found", status: 404 }),
    );
    expect(() => parseToolReply('{"error":{"message":"bad"}}')).toThrow(expect.objectContaining({ code: "tool" }));
  });
});
