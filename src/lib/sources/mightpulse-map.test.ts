import { describe, expect, it } from "vitest";
import { playerObservation } from "@/lib/ingest/schema";
import { rankRows, type MpPlayerEnvelope } from "./mightpulse";
import { envelopeToObservation, gearTier } from "./mightpulse-map";

// Extrait d'une vraie réponse /players/{id}?include=base,heroes,ranks,gov_gear.
const env = {
  ok: true,
  governor_id: 122168213,
  fresh: true,
  refresh: "none",
  cached_at: 1796925589.33,
  player: {
    uid: 30991620,
    governor_id: 122168213,
    nick_name: "K54 O'Hooligan",
    kid: 54,
    power: 353241677,
    town_center_level: 65,
    kills: 3966325,
    avatar_url: "/assets/icons/hero_headpic_50004.png",
    alliance: { aid: 6300041, abbr: "duM", name: "TheJousters", flag_url: "/assets/icons/capital_icon_got_4.png" },
  },
  heroes: [{ id: 50024, name: "Long Fei", level: 80, star: 25, stars: 4, quality: null, power: null, icon: "/assets/icons/hero_headpic_50024.png" }],
  gov_gear: {
    hidden: false,
    items: [
      { slot: "Helmet", name: "Dominus Circlet", quality: 5, tier: "Gold T1", star: 1, strength_level: 20, score: 86500, combat: 1668720, icon: "/assets/icons/lordsequipment_icon_1004.png" },
      { slot: "Charm", name: "Lion's Valor", quality: 5, tier: "Gold T1", star: null, strength_level: 19, score: 80250, combat: 1607520 },
    ],
  },
} as unknown as MpPlayerEnvelope;

describe("envelopeToObservation (réponse réelle)", () => {
  it("accepte une qualité numérique et des étoiles nulles", () => {
    const obs = envelopeToObservation(env);
    expect(playerObservation.safeParse(obs).success).toBe(true);
    expect(obs.gear?.[0]).toMatchObject({ slot: "Helmet", tier: "mythic", level: 20, stars: 1, power: 1668720 });
    expect(obs.gear?.[1]).toMatchObject({ slot: "Charm", stars: 0 });
    expect(obs.heroes?.[0]).toMatchObject({ heroId: "long-fei", stars: 4, level: 80 });
    expect(obs.avatarUrl).toBe("https://mightpulse.com/assets/icons/hero_headpic_50004.png");
    expect(obs.alliance).toMatchObject({ tag: "duM", name: "TheJousters" });
  });
});

describe("gearTier", () => {
  it("préfère quality_key, puis le texte, le nombre, le palier", () => {
    expect(gearTier({ slot: "x", quality: 5, quality_key: "Mythic" })).toBe("mythic");
    expect(gearTier({ slot: "x", quality: "Legendary" })).toBe("legendary");
    expect(gearTier({ slot: "x", quality: 4 })).toBe("epic");
    expect(gearTier({ slot: "x", quality: 99, tier: "Gold T1" })).toBe("gold t1");
    expect(gearTier({ slot: "x" })).toBe("unknown");
  });
});

describe("rankRows", () => {
  it("lit boards[].rows (réponse réelle) et les formes à plat", () => {
    const row = { governor_id: 42348252, nick_name: "Monkey Yuan", score: 827162461 };
    expect(rankRows({ boards: [{ key: "personal_power", rows: [row] }] }, "personal_power")).toEqual([row]);
    expect(rankRows({ rows: [row] })).toEqual([row]);
    expect(rankRows({})).toEqual([]);
  });
});
