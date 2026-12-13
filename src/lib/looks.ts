import { msg } from "@/i18n/translate";
/**
 * Niveaux des troupes (palier T et or véritable TG, relevés dans les rapports
 * de combat) et apparences équipées (ville, marche, cadre…) d'un joueur.
 */

export interface TroopLevel {
  /** 1 infanterie, 2 cavalerie, 3 archers. */
  type: number;
  tier: number | null;
  tg: number | null;
  /** Date du rapport de combat où ce niveau a été vu (ISO). */
  at: string | null;
}

export interface Skin {
  type: number;
  id: number;
  /** Fin de validité (ISO) pour une apparence temporaire, sinon null. */
  expiresAt: string | null;
}

export const TROOP_NAMES: Record<number, string> = { 1: msg("Infanterie"), 2: msg("Cavalerie"), 3: msg("Archers") };

/** Types d'apparence du jeu (numéro skintype) -> libellé. */
export const SKIN_TYPES: Record<number, string> = {
  1: msg("Ville"),
  2: msg("Marche"),
  3: msg("Plaque de nom"),
  4: msg("Cadre d'avatar"),
  5: msg("Titre"),
  6: msg("Téléportation"),
  7: msg("Bulle de discussion"),
  8: msg("Fond de profil"),
  9: msg("Carte de profil"),
  11: msg("Ralliement"),
};

export const skinLabel = (type: number) => SKIN_TYPES[type] ?? `Apparence ${type}`;

/** Image d'une apparence (chez la source, à passer par img()). */
export function skinImageUrl(s: Pick<Skin, "type" | "id">): string {
  const base = "https://jeabslist.com/assets/";
  if (s.type === 4) return `${base}avatar_frames/${s.id}.png`;
  if (s.type === 7) return `${base}decorate/chat/chat_${s.id}.png`;
  if (s.type === 11) return `${base}decorate/assemble/assemble_${s.id}_1.png`;
  return `${base}decorate/skin_icons/${s.id}.png`;
}

const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : null);
const iso = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);

/** troops_unlocked de la source -> niveaux par type de troupe (vide si rien de connu). */
export function parseTroops(v: unknown): TroopLevel[] {
  const classes = (v as { classes?: unknown } | null)?.classes;
  if (!Array.isArray(classes)) return [];
  return classes
    .flatMap((c): TroopLevel[] => {
      const o = (c ?? {}) as Record<string, unknown>;
      const type = int(o.type);
      const tier = int(o.tier);
      const tg = o.tg_known === false ? null : int(o.tg);
      if (!type || (tier == null && tg == null)) return [];
      return [{ type, tier, tg, at: iso(o.observed_at) }];
    })
    .sort((a, b) => a.type - b.type);
}

/** decorations (get_player) ou extras.skins (get_player_hero_gear) -> apparences. */
export function parseSkins(v: unknown, now = Date.now()): Skin[] {
  if (!Array.isArray(v)) return [];
  return v
    .flatMap((x): Skin[] => {
      const o = (x ?? {}) as Record<string, unknown>;
      const type = int(o.skintype);
      const id = int(o.id);
      if (!type || !id) return [];
      const exp = int(o.expire_ts);
      const expiresAt = exp != null && exp > 0 ? new Date(exp * 1000).toISOString() : null;
      // Apparence temporaire déjà expirée : plus équipée.
      if (expiresAt && Date.parse(expiresAt) < now) return [];
      return [{ type, id, expiresAt }];
    })
    .sort((a, b) => a.type - b.type);
}

/** Lecture tolérante du JSON stocké. */
export function readTroops(v: unknown): TroopLevel[] {
  return Array.isArray(v) ? (v as TroopLevel[]).filter((t) => t && typeof t.type === "number") : [];
}
export function readSkins(v: unknown): Skin[] {
  return Array.isArray(v) ? (v as Skin[]).filter((s) => s && typeof s.type === "number" && typeof s.id === "number") : [];
}
