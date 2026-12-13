/** Emplacements d'équipement, dans l'ordre d'affichage (clés en majuscules). */
export const GEAR_LABELS: Record<string, string> = {
  HELMET: "Casque",
  CHEST: "Torse",
  ARMOR: "Armure",
  LEGS: "Jambes",
  GLOVES: "Gants",
  BOOTS: "Bottes",
  WEAPON: "Arme",
  ACCESSORY: "Accessoire",
  RING: "Anneau",
  AMULET: "Amulette",
  CHARM: "Talisman",
};
const GEAR_ORDER = Object.keys(GEAR_LABELS);

/** Nom français de l'emplacement. */
export function slotLabel(slot: string) {
  return GEAR_LABELS[slot.toUpperCase()] ?? `Emplacement ${slot}`;
}

/** Rang d'affichage d'un emplacement (inconnus à la fin). */
export function gearRank(slot: string) {
  const i = GEAR_ORDER.indexOf(slot.toUpperCase());
  return i === -1 ? GEAR_ORDER.length : i;
}

/** Libellé d'une pièce : nom donné par la source, sinon traduction de l'emplacement. */
export function gearLabel(slot: string, name?: string | null) {
  return name || slotLabel(slot);
}

const TROOP_BY_CODE: Record<number, string> = { 1: "Infanterie", 2: "Cavalerie", 3: "Archers" };

/** Talisman serti : code du jeu = type de troupe × 100 + niveau (222 = cavalerie, niv. 22). 0 = emplacement vide. */
export function decodeCharm(code: number): { level: number; troop: string | null } | null {
  if (!code) return null;
  return { level: code % 100, troop: TROOP_BY_CODE[Math.floor(code / 100)] ?? null };
}

export const TIER_LABELS: Record<string, string> = {
  common: "Commun",
  uncommon: "Peu commun",
  rare: "Rare",
  epic: "Épique",
  legendary: "Légendaire",
  mythic: "Mythique",
};
const TIER_PLURALS: Record<string, string> = {
  common: "communs", uncommon: "peu communs", rare: "rares", epic: "épiques", legendary: "légendaires", mythic: "mythiques",
};
/** Du plus haut au plus bas. */
export const TIER_ORDER = ["mythic", "legendary", "epic", "rare", "uncommon", "common"];

export function tierRank(tier: string) {
  const i = TIER_ORDER.indexOf(tier.toLowerCase());
  return i === -1 ? TIER_ORDER.length : i;
}

export function tierLabel(tier: string, count?: number) {
  const t = tier.toLowerCase();
  if (count != null && count > 1) return `${count} ${TIER_PLURALS[t] ?? t}`;
  const one = TIER_LABELS[t] ?? tier;
  return count != null ? `${count} ${one.toLowerCase()}` : one;
}

/**
 * Pièce d'équipement de héros telle qu'affichée dans le jeu : « +N » =
 * amélioration (repart de 0 quand la pièce passe rouge, à 100), « Nv » = raffinage.
 */
export function heroGearDisplay(g: { level: number; refine: number; quality: string | null }) {
  const red = g.quality === "red";
  return { red, plus: red ? Math.max(0, g.level - 100) : g.level, lvl: g.refine };
}

const GOV_COLORS: Record<string, string> = { red: "Rouge", gold: "Or", purple: "Violet", blue: "Bleu", green: "Vert", grey: "Gris" };
// Anciennes valeurs (qualité seule) -> couleur du jeu.
const GOV_LEGACY: Record<string, string> = { legendary: "red", mythic: "gold", epic: "purple", rare: "blue", uncommon: "green", common: "grey" };

/** Équipement du gouverneur : « red t6 » -> couleur, palier et libellé « Rouge T6 ». */
export function govTier(tier: string): { color: string; t: number | null; label: string } {
  const v = tier.toLowerCase().trim();
  const m = v.match(/^([a-z]+)\s*t(\d+)$/);
  const color = m ? m[1] : (GOV_LEGACY[v] ?? v);
  const t = m ? Number(m[2]) : null;
  const name = GOV_COLORS[color] ?? color;
  return { color, t, label: t != null ? `${name} T${t}` : name };
}

/** Fond et bordure d'une pièce de gouverneur selon sa couleur. */
export const GOV_TONE: Record<string, string> = {
  red: "border-rose-500/70 bg-rose-500/25",
  gold: "border-gold/70 bg-gold/20",
  purple: "border-violet-400/60 bg-violet-400/20",
  blue: "border-sky-400/60 bg-sky-400/20",
  green: "border-emerald-400/60 bg-emerald-400/20",
};

/** Pastille colorée par qualité (fond + bordure + texte). */
export const TIER_PILL: Record<string, string> = {
  common: "border-line bg-elev-2 text-dim",
  uncommon: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
  rare: "border-sky-400/40 bg-sky-400/10 text-sky-300",
  epic: "border-violet-400/40 bg-violet-400/10 text-violet-300",
  legendary: "border-gold/50 bg-gold/10 text-gold",
  mythic: "border-rose-400/40 bg-rose-400/10 text-rose-300",
};

export const SOURCE_LABELS: Record<string, string> = {
  GIFTCODE_API: "API officielle (base)",
  COMMUNITY: "Communauté",
  IMPORT: "Import",
  MANUAL: "Manuel",
  DEMO: "Démo",
  MIGHTPULSE: "C2M Core",
  JEABSLIST: "C2M Core",
};

export const TIER_COLORS: Record<string, string> = {
  common: "text-dim",
  uncommon: "text-emerald-300",
  rare: "text-sky-300",
  epic: "text-violet-300",
  legendary: "text-gold",
  mythic: "text-rose-300",
};

/** Noms publics des tâches de collecte (sans nom de fournisseur). */
export const JOB_LABELS: Record<string, string> = {
  daily: "Synchro quotidienne",
  kvk: "Affiches KvK",
  "kvk-scores": "Scores KvK",
  jeabslist: "Royaumes et historiques KvK",
  "jeabslist-leads": "Nouveaux gouverneurs",
  "jeabslist-gear": "Équipement des héros",
  "jeabslist-island": "Îles des joueurs",
  giftcodes: "Codes cadeaux",
  "on-demand": "Consultation",
};
/** Identifiants publics des tâches (API) : jamais le nom d'une source externe. */
export const JOB_IDS: Record<string, string> = { jeabslist: "kingdoms", "jeabslist-leads": "new-players", "jeabslist-gear": "hero-gear", "jeabslist-island": "islands" };

const SOURCE_NAME = /jeabslist|mightpulse/i;
/** Libellé affiché d'une tâche ; une tâche inconnue ne montre jamais le nom d'une source. */
export const jobLabel = (job: string) => JOB_LABELS[job] ?? (SOURCE_NAME.test(job) ? "Synchro" : job);
/** Identifiant public d'une tâche (API). */
export const jobId = (job: string) => JOB_IDS[job] ?? (SOURCE_NAME.test(job) ? "sync" : job);
