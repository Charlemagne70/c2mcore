import type { PlayerObservationInput } from "@/lib/ingest/schema";
import { EXCLUSIVE_NAMES, GOV_GEAR, HERO_GEAR_NAMES } from "@/lib/game-catalog";
import type { JlHero, JlKingdom, JlLordEquipment, JlPlayer } from "./jeabslist";

const big = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : Math.round(v));

/** URL d'image exploitable (absolue http/https), sinon null. */
export function jlImageUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const url = new URL(u, "https://jeabslist.com");
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Héros connu (slug + nom), indexé par l'ID numérique du jeu. */
export type HeroNames = Map<number, { slug: string; name: string }>;

/** ID numérique du jeu tiré d'une URL d'icône « hero_headpic_50034.png ». */
export function heroGameId(iconUrl: string | null | undefined): number | null {
  const m = iconUrl?.match(/hero_headpic_(\d+)\./);
  return m ? Number(m[1]) : null;
}

export function jlHeroToObservation(h: JlHero, names?: HeroNames) {
  const known = names?.get(h.id);
  return {
    heroId: known?.slug ?? `hero-${h.id}`,
    name: known?.name ?? `Héros ${h.id}`,
    iconUrl: `https://mightpulse.com/assets/icons/hero_headpic_${h.id}.png`,
    // Un héros « entraîné » garde lv = 1 et porte son vrai niveau dans training_lev.
    level: Math.max(1, h.lv ?? 1, h.training_lev ?? 1),
    stars: Math.min(5, Math.max(0, Math.floor((h.star ?? 0) / 6))),
    power: null,
    ...(h.pos != null ? { position: h.pos } : {}),
    ...(h.skills?.length ? { skillLevels: h.skills.map((s) => Math.max(0, s.level ?? 0)) } : {}),
    ...(h.exclusive_equip_lv != null && h.exclusive_equip_lv > 0
      ? { exclusive: { name: EXCLUSIVE_NAMES[h.id] ?? null, level: h.exclusive_equip_lv } }
      : {}),
    ...(h.equipment?.length ? { gear: jlHeroGear(h.equipment) } : {}),
  };
}

const GEAR_SLOTS: Record<number, string> = { 1: "Helmet", 2: "Gloves", 3: "Armor", 4: "Boots" };
const GEAR_QUALITY: Record<number, string> = { 1: "common", 2: "uncommon", 3: "rare", 4: "epic", 5: "mythic" };

/**
 * Équipement d'un héros au format des fiches complètes. L'ID de pièce se lit
 * 10 · emplacement · troupe · qualité · 01 ; une pièce mythique améliorée
 * au-delà de 100 est « rouge ».
 */
export function jlHeroGear(items: NonNullable<JlHero["equipment"]>) {
  return items
    .filter((g) => Number.isInteger(g?.eid) && g.eid > 0)
    .map((g) => {
      const digits = String(g.eid);
      const sid = g.sid ?? Number(digits[2]);
      const q = Number(digits[4]);
      const level = Math.max(0, g.slv ?? 0);
      const quality = q === 5 && level > 100 ? "red" : (GEAR_QUALITY[q] ?? null);
      return {
        slot: GEAR_SLOTS[sid] ?? String(sid),
        name: HERO_GEAR_NAMES[g.eid] ?? null,
        level,
        refine: Math.max(0, g.rlv ?? 0),
        quality,
        iconUrl: `https://mightpulse.com/assets/icons/equipment_icon_${g.eid}.png`,
        order: sid,
      };
    })
    .sort((a, b) => a.order - b.order)
    .map((g) => ({ slot: g.slot, name: g.name, level: g.level, refine: g.refine, quality: g.quality, iconUrl: g.iconUrl }));
}

/**
 * Joueur Jeabslist -> observation d'ingestion. `alliances` (abréviation -> nom)
 * sert aux lignes de classement, qui ne donnent que l'abréviation.
 * Renvoie null si l'ID ou le royaume manquent.
 */
export function jlPlayerToObservation(
  p: JlPlayer,
  opts: { kingdomId?: number; alliances?: Map<string, string>; capturedAt?: Date; heroNames?: HeroNames } = {},
): PlayerObservationInput | null {
  const kingdomId = p.kingdom ?? p.kid ?? opts.kingdomId;
  const id = String(p.id ?? "");
  if (!/^\d+$/.test(id) || !kingdomId || kingdomId < 1) return null;

  let alliance: PlayerObservationInput["alliance"];
  if (p.alliance) {
    alliance = p.alliance.abbr ? { tag: p.alliance.abbr, name: p.alliance.name || p.alliance.abbr } : null;
  } else if (p.alliance_abbr) {
    alliance = { tag: p.alliance_abbr, name: opts.alliances?.get(p.alliance_abbr) ?? p.alliance_abbr };
  } else if (p.alliance === null) {
    alliance = null;
  } // sinon undefined : alliance inconnue, on ne touche pas à celle connue.

  const updated = p.updated_at ? new Date(p.updated_at) : null;
  const heroes = (p.hero_gear?.heroes ?? []).filter((h) => Number.isInteger(h?.id) && h.id > 0);
  return {
    playerId: id,
    nickname: p.name || id,
    kingdomId,
    capturedAt: opts.capturedAt ?? (updated && !Number.isNaN(updated.getTime()) ? updated : new Date()),
    avatarUrl: jlImageUrl(p.avatar_url),
    castleLevel: p.town_hall_level || null,
    power: big(p.power),
    kills: big(p.kills),
    // Tag hors format (> 8 caractères) : on l'ignore plutôt que de rejeter le joueur.
    alliance: alliance && alliance.tag.length > 8 ? undefined : alliance,
    ...(heroes.length ? { heroes: heroes.map((h) => jlHeroToObservation(h, opts.heroNames)) } : {}),
    ...(p.vip != null && p.vip > 0 ? { vip: p.vip } : {}),
  };
}

const GOV_SLOTS: Record<number, string> = { 1: "Helmet", 2: "Charm", 3: "Chest", 4: "Legs", 5: "Accessory", 6: "Weapon" };

/** Nom et icône d'une pièce de gouverneur : palier exact, sinon le plus proche de même couleur. */
function govGearLook(slot: number, color: string, tier: number): [string, number] | null {
  const exact = GOV_GEAR[`${slot}:${color}:${tier}`] ?? GOV_GEAR[`${slot}:${color}`];
  if (exact) return exact;
  for (let d = 1; d <= 6; d++) {
    const near = GOV_GEAR[`${slot}:${color}:${tier - d}`] ?? GOV_GEAR[`${slot}:${color}:${tier + d}`];
    if (near) return near;
  }
  return null;
}

/**
 * Équipement du gouverneur (extras.lord_equipment) au format des fiches
 * complètes : « red t6 », niveau d'amélioration, étoiles et talismans
 * (codes du jeu, 0 = emplacement vide).
 */
export function jlLordEquipment(items: JlLordEquipment[] | null | undefined) {
  return (items ?? []).flatMap((e) => {
    const d = e?.decoded;
    if (!d?.slot || !GOV_SLOTS[d.slot]) return [];
    const color = (d.rarity ?? "").toLowerCase().trim() || "unknown";
    const tier = d.tier && d.tier > 0 ? d.tier : null;
    const look = govGearLook(d.slot, color, tier ?? 0);
    const charms = [...(d.charms ?? [])]
      .sort((a, b) => (a.socket ?? 0) - (b.socket ?? 0))
      .map((c) => (c.empty ? 0 : Math.max(0, c.id ?? 0)));
    return [{
      slot: GOV_SLOTS[d.slot],
      name: look?.[0] ?? null,
      iconUrl: look ? `https://mightpulse.com/assets/icons/lordsequipment_icon_${look[1]}.png` : null,
      tier: tier ? `${color} t${tier}` : color,
      level: Math.max(0, d.level ?? 0),
      stars: Math.max(0, d.stars ?? 0),
      power: null,
      ...(charms.length ? { charms } : {}),
    }];
  });
}

/** Total d'une statistique de royaume (ex. "power" = somme du top 100). */
export function jlKingdomStat(k: JlKingdom, key: string): number | null {
  const s = k.stats?.find((x) => x.key === key);
  return s && Number.isFinite(s.total) ? s.total : null;
}
