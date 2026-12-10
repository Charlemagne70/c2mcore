export const GEAR_LABELS: Record<string, string> = {
  HELMET: "Casque",
  ARMOR: "Armure",
  GLOVES: "Gants",
  BOOTS: "Bottes",
  RING: "Anneau",
  AMULET: "Amulette",
};

/** Libellé d'une pièce : nom donné par la source, sinon traduction de l'emplacement. */
export function gearLabel(slot: string, name?: string | null) {
  return name || GEAR_LABELS[slot.toUpperCase()] || `Emplacement ${slot}`;
}

export const POWER_BREAKDOWN = [
  ["troopPower", "Troupes"],
  ["heroPower", "Héros"],
  ["buildingPower", "Bâtiments"],
  ["researchPower", "Recherche"],
  ["gearPower", "Équipement gouverneur"],
  ["charmPower", "Charmes"],
  ["petPower", "Familiers"],
] as const;

export const SOURCE_LABELS: Record<string, string> = {
  GIFTCODE_API: "API officielle (base)",
  COMMUNITY: "Communauté",
  IMPORT: "Import",
  MANUAL: "Manuel",
  DEMO: "Démo",
  MIGHTPULSE: "MightPulse",
  JEABSLIST: "Jeabslist",
};

export const TIER_COLORS: Record<string, string> = {
  common: "text-dim",
  rare: "text-sky-300",
  epic: "text-violet-300",
  legendary: "text-gold",
  mythic: "text-rose-300",
};
