import type { PlayerObservationInput } from "@/lib/ingest/schema";
import type { JlHero, JlKingdom, JlPlayer } from "./jeabslist";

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
  };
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

/** Total d'une statistique de royaume (ex. "power" = somme du top 100). */
export function jlKingdomStat(k: JlKingdom, key: string): number | null {
  const s = k.stats?.find((x) => x.key === key);
  return s && Number.isFinite(s.total) ? s.total : null;
}
