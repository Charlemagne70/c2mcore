import { describe, expect, it } from "vitest";
import { playerObservation } from "@/lib/ingest/schema";
import { rankRows, type MpPlayerEnvelope } from "./mightpulse";
import { boardsToRanks, charmIconUrl, envelopeToObservation, exclusiveIconUrl, gearTier } from "./mightpulse-map";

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
    expect(obs.gear?.[0]).toMatchObject({ slot: "Helmet", tier: "gold t1", level: 20, stars: 1, power: 1668720 });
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

describe("détail des héros et talismans", () => {
  // Formes réelles (joueur 49102183), raccourcies.
  const full = {
    ...env,
    heroes: [{
      id: 50034, name: "Diego", level: 80, star: 30, stars: 5, quality: null, power: null, icon: "/assets/icons/hero_headpic_50034.png",
      position: 1,
      skill_levels: [{ id: 500341, level: 5 }, { id: 500342, level: 4 }],
      exclusive_gear_level: 10,
      exclusive_gear: { id: 1050034, name: "Meteor Blade", level: 10, slot: "Exclusive" },
      gear: [
        { sid: 2, slot: "Gloves", name: "Champion's Gloves", enhancement_level: 180, refine_level: 12, quality_key: "legendary" },
        { eid: 1011501, sid: 1, slot: "Helmet", name: "Champion's Helm", enhancement_level: 200, refine_level: 20, quality_key: "legendary", red: true },
      ],
    }],
    gov_gear: {
      hidden: false,
      items: [{ slot: "Helmet", name: "Imperial Diadem", quality: 6, tier: "Red T6", star: 3, strength_level: 58, gems: [{ slot: 2, id: 221 }, { slot: 1, id: 222 }] }],
    },
  } as unknown as MpPlayerEnvelope;

  it("garde position, compétences, arme exclusive et équipement", () => {
    const h = playerObservation.parse(envelopeToObservation(full)).heroes![0];
    expect(h).toMatchObject({ position: 1, skillLevels: [5, 4], exclusive: { name: "Meteor Blade", level: 10 } });
    expect(h.gear!.map((g) => [g.slot, g.level, g.refine, g.quality])).toEqual([["Helmet", 200, 20, "red"], ["Gloves", 180, 12, "legendary"]]);
  });

  it("donne l'image de chaque pièce et de l'arme exclusive", () => {
    const h = playerObservation.parse(envelopeToObservation(full)).heroes![0];
    expect(h.gear![0].iconUrl).toBe("https://mightpulse.com/assets/icons/equipment_icon_1011501.png");
    expect(h.gear![1].iconUrl).toBeNull();
    expect(exclusiveIconUrl(h.iconUrl)).toBe("https://mightpulse.com/assets/icons/equipment_icon_1050034.png");
    expect(charmIconUrl(222)).toBe("https://mightpulse.com/static/charms/222.webp");
    expect(charmIconUrl(0)).toBeNull();
  });

  it("garde les talismans dans l'ordre des emplacements, et le palier du jeu", () => {
    const g = playerObservation.parse(envelopeToObservation(full)).gear![0];
    expect(g.charms).toEqual([222, 221]);
    expect(g.tier).toBe("red t6");
  });

  it("sans détail, ne renvoie pas de champs vides qui effaceraient l'existant", () => {
    const h = envelopeToObservation(env).heroes![0];
    expect(h.gear).toBeUndefined();
    expect(h.skillLevels).toBeUndefined();
    expect(h.exclusive).toBeUndefined();
    expect(h.position).toBeUndefined();
    expect(envelopeToObservation(env).gear![0]).not.toHaveProperty("charms");
  });
});

describe("classements, VIP et activité", () => {
  // Formes réelles (joueur 21932762, royaume 265), raccourcies.
  const withRanks = {
    ...env,
    player: { ...env.player, vip: 12, last_active_at: 1789401853, alliance: { aid: 1, abbr: "LUV", name: "Veritas", rank: 4 } },
    ranks: {
      leaderboards: [
        { name: "Personal Power", value: 619809135, value_label: null, kingdom_rank: 38, rank_type: 3 },
        { name: "Forest of Life", value: 20238, value_label: "24-8", kingdom_rank: null, rank_type: 22 },
        { name: "Inconnu", value: 1, kingdom_rank: 1, rank_type: 999 },
      ],
    },
  } as unknown as MpPlayerEnvelope;

  it("lit VIP, rang d'alliance et dernière activité", () => {
    const obs = playerObservation.parse(envelopeToObservation(withRanks));
    expect(obs).toMatchObject({ vip: 12, allianceRank: 4 });
    expect(obs.lastActiveAt?.toISOString()).toBe("2026-09-14T16:04:13.000Z");
  });

  it("traduit les classements de la fiche (hors top 100 = rang null, inconnus ignorés)", () => {
    expect(playerObservation.parse(envelopeToObservation(withRanks)).ranks).toEqual([
      { board: "personal_power", rank: 38, score: 619809135n, scoreLabel: null },
      { board: "forest_of_life", rank: null, score: 20238n, scoreLabel: "24-8" },
    ]);
  });

  it("lit tous les tableaux d'un royaume, sauf ceux des alliances", () => {
    const body = {
      ok: true,
      kid: 265,
      boards: [
        { key: "alliance_power", type: 1, rows: [{ rank: 1, aid: 9, abbr: "LUV", score: 1 }] },
        { key: "troop_power", type: 9, rows: [{ rank: 39, governor_id: 21932762, score: 418007990 }] },
        { key: "single_hero", type: 7, rows: [{ rank: 9, governor_id: 21932762, score: 16322763, hero_name: "Diego" }] },
      ],
    };
    expect(boardsToRanks(body, 265)).toEqual([
      { playerId: "21932762", kingdomId: 265, board: "troop_power", rank: 39, score: 418007990n, scoreLabel: null, heroName: null },
      { playerId: "21932762", kingdomId: 265, board: "single_hero", rank: 9, score: 16322763n, scoreLabel: null, heroName: "Diego" },
    ]);
  });
});

describe("qualité des héros", () => {
  it("accepte une qualité en nombre ou en texte (plantait la synchro nocturne)", async () => {
    const { heroToObservation, qualityKey } = await import("./mightpulse-map");
    expect(qualityKey(5)).toBe("mythic");
    expect(qualityKey("Epic")).toBe("epic");
    expect(qualityKey(null)).toBeUndefined();
    expect(() => heroToObservation({ id: 1, name: "Diego", level: 80, quality: 5 } as never)).not.toThrow();
    expect(heroToObservation({ id: 1, name: "Diego", level: 80, quality: 5 } as never).rarity).toBe("mythic");
  });
});
