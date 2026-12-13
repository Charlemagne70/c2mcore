import { msg } from "@/i18n/translate";
/**
 * Classements du jeu (top 100 par royaume). Les clés sont celles des tableaux
 * `include=boards` ; `type` est l'identifiant numérique du jeu (rank_type),
 * utilisé par les classements renvoyés avec la fiche d'un joueur.
 */
export type BoardGroup = "power" | "progress" | "trial";

export interface BoardMeta {
  key: string;
  type: number;
  label: string;
  group: BoardGroup;
  /** Part de la puissance du gouverneur (répartition). */
  part?: boolean;
}

export const BOARDS: BoardMeta[] = [
  { key: "personal_power", type: 3, label: msg("Puissance"), group: "power" },
  { key: "kills", type: 4, label: msg("Ennemis tués"), group: "power" },
  { key: "troop_power", type: 9, label: msg("Troupes"), group: "power", part: true },
  { key: "hero_total", type: 8, label: msg("Héros"), group: "power", part: true },
  { key: "hero_no_equip", type: 12, label: msg("Héros (sans équipement)"), group: "power" },
  { key: "hero_equip", type: 13, label: msg("Équipement des héros"), group: "power" },
  { key: "research_power", type: 11, label: msg("Recherche"), group: "power", part: true },
  { key: "master_power", type: 29, label: msg("Maîtrise"), group: "power", part: true },
  { key: "gov_charm", type: 15, label: msg("Charmes du gouverneur"), group: "power", part: true },
  { key: "gov_gear", type: 14, label: msg("Équipement du gouverneur"), group: "power", part: true },
  { key: "building_power", type: 10, label: msg("Bâtiments"), group: "power", part: true },
  { key: "pet_power", type: 16, label: msg("Familiers"), group: "power", part: true },
  { key: "single_hero", type: 7, label: msg("Meilleur héros"), group: "power" },
  { key: "town_center", type: 5, label: msg("Centre-ville"), group: "progress" },
  { key: "rebel_conquest", type: 6, label: msg("Conquête rebelle (étape)"), group: "progress" },
  { key: "mystic_trial", type: 20, label: msg("Épreuve mystique"), group: "progress" },
  { key: "migrant_score", type: 19, label: msg("Score de transfert"), group: "progress" },
  { key: "island_prosperity", type: 18, label: msg("Prospérité de l'île"), group: "progress" },
  { key: "coliseum", type: 21, label: msg("Colisée"), group: "trial" },
  { key: "forest_of_life", type: 22, label: msg("Forêt de vie"), group: "trial" },
  { key: "crystal_cave", type: 23, label: msg("Grotte de cristal"), group: "trial" },
  { key: "knowledge_nexus", type: 24, label: msg("Nexus du savoir"), group: "trial" },
  { key: "molten_fort", type: 25, label: msg("Fort en fusion"), group: "trial" },
  { key: "radiant_spire", type: 26, label: msg("Flèche radieuse"), group: "trial" },
];

export const BOARD_BY_KEY = new Map(BOARDS.map((b) => [b.key, b]));
export const BOARD_BY_TYPE = new Map(BOARDS.map((b) => [b.type, b]));

export const BOARD_GROUPS: { group: BoardGroup; label: string }[] = [
  { group: "power", label: msg("Puissance et combat") },
  { group: "progress", label: msg("Progression") },
  { group: "trial", label: msg("Épreuve mystique : tours") },
];

/** Parts de la répartition de la puissance, dans l'ordre d'affichage. */
export const POWER_PARTS = BOARDS.filter((b) => b.part);
