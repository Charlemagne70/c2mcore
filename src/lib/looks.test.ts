import { describe, expect, it } from "vitest";
import { parseSkins, parseTroops, skinImageUrl, skinLabel } from "./looks";
import { img } from "./img";

describe("troupes et apparences", () => {
  it("lit les niveaux de troupes", () => {
    const t = parseTroops({ classes: [
      { type: 2, tier: 10, tg: 8, tg_known: true, observed_at: "2026-12-05T12:22:09Z" },
      { type: 1, tier: 11, tg: 8, tg_known: true, observed_at: "2026-12-05T12:22:09Z" },
      { type: 3, tier: 11, tg: 3, tg_known: false },
      { type: 0, tier: 5 },
    ] });
    expect(t).toEqual([
      { type: 1, tier: 11, tg: 8, at: "2026-12-05T12:22:09.000Z" },
      { type: 2, tier: 10, tg: 8, at: "2026-12-05T12:22:09.000Z" },
      { type: 3, tier: 11, tg: null, at: null },
    ]);
    expect(parseTroops(null)).toEqual([]);
  });
  it("lit les apparences et ignore les expirées", () => {
    const now = Date.parse("2026-12-13T00:00:00Z");
    const s = parseSkins([
      { skintype: 4, id: 6080310, expire_ts: -1 },
      { skintype: 5, id: 6090010, expire_ts: 1893456000 },
      { skintype: 5, id: 6090011, expire_ts: 1700000000 },
      { skintype: 1, id: 6000560, expire_ts: -1 },
    ], now);
    expect(s.map((x) => x.id)).toEqual([6000560, 6080310, 6090010]);
    expect(s[2].expiresAt).toBe("2030-01-01T00:00:00.000Z");
  });
  it("donne une image servie par notre proxy", () => {
    expect(img(skinImageUrl({ type: 4, id: 6080310 }))).toBe("/img/jl/assets/avatar_frames/6080310.png");
    expect(img(skinImageUrl({ type: 7, id: 6040003 }))).toBe("/img/jl/assets/decorate/chat/chat_6040003.png");
    expect(img(skinImageUrl({ type: 11, id: 6087002 }))).toBe("/img/jl/assets/decorate/assemble/assemble_6087002_1.png");
    expect(img(skinImageUrl({ type: 1, id: 6000560 }))).toBe("/img/jl/assets/decorate/skin_icons/6000560.png");
    expect(skinLabel(99)).toBe("Apparence 99");
  });
});
