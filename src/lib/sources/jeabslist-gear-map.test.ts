import { describe, expect, it } from "vitest";
import { heroObservation } from "@/lib/ingest/schema";
import { jlHeroGear, jlHeroToObservation } from "./jeabslist-map";

// Diego de Charlemagne7z, tel que renvoyé par get_player_hero_gear.
const diego = {
  slot: 1, id: 50034, lv: 80, star: 30, pos: 1,
  skills: [{ id: 500341, level: 5 }, { id: 500342, level: 5 }, { id: 500343, level: 5 }],
  exclusive_equip: 1050034, exclusive_equip_lv: 10,
  equipment: [
    { eid: 1011501, slv: 179, rlv: 15, sid: 1 },
    { eid: 1031501, slv: 192, rlv: 16, sid: 3 },
    { eid: 1041501, slv: 179, rlv: 15, sid: 4 },
    { eid: 1021501, slv: 179, rlv: 16, sid: 2 },
  ],
};

describe("équipement Jeabslist", () => {
  it("donne le même résultat que la fiche complète", () => {
    const g = jlHeroGear(diego.equipment);
    expect(g.map((x) => x.slot)).toEqual(["Helmet", "Gloves", "Armor", "Boots"]);
    expect(g[0]).toEqual({
      slot: "Helmet", name: "Champion's Helm", level: 179, refine: 15, quality: "red",
      iconUrl: "https://mightpulse.com/assets/icons/equipment_icon_1011501.png",
    });
  });

  it("qualité d'après l'ID, rouge seulement au-delà de 100", () => {
    expect(jlHeroGear([{ eid: 1013501, slv: 0, rlv: 0, sid: 1 }])[0].quality).toBe("mythic");
    expect(jlHeroGear([{ eid: 1012401, slv: 80, rlv: 3, sid: 1 }])[0]).toMatchObject({ quality: "epic", name: "Crusader's Armet" });
    expect(jlHeroGear([{ eid: 1023201, slv: 10, rlv: 0 }])[0]).toMatchObject({ slot: "Gloves", quality: "uncommon" });
  });

  it("héros complet valide pour l'ingestion", () => {
    const obs = heroObservation.parse(jlHeroToObservation(diego));
    expect(obs).toMatchObject({ level: 80, stars: 5, position: 1, skillLevels: [5, 5, 5], exclusive: { level: 10 } });
    expect(obs.gear).toHaveLength(4);
  });
});

describe("équipement du gouverneur Jeabslist", () => {
  it("donne pièces, palier et talismans au format des fiches complètes", async () => {
    const { jlLordEquipment } = await import("./jeabslist-map");
    const g = jlLordEquipment([
      { decoded: { slot: 1, level: 58, rarity: "red", tier: 6, stars: 3, charms: [{ socket: 2, id: 222 }, { socket: 1, id: 222 }, { socket: 3, id: 0, empty: true }] } },
      { decoded: { slot: 6, level: 40, rarity: "gold", tier: 2, stars: 1, charms: [] } },
      { decoded: { slot: 9 } },
    ]);
    expect(g).toHaveLength(2);
    expect(g[0]).toMatchObject({ slot: "Helmet", name: "Imperial Diadem", tier: "red t6", level: 58, stars: 3, charms: [222, 222, 0] });
    expect(g[0].iconUrl).toMatch(/lordsequipment_icon_1008\.png$/);
    expect(g[1]).toMatchObject({ slot: "Weapon", tier: "gold t2" });
  });
});
