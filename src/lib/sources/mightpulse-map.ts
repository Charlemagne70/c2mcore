import type { PlayerObservationInput } from "@/lib/ingest/schema";
import type { MpGovGearItem, MpHero, MpPlayerBase, MpPlayerEnvelope } from "./mightpulse";

const big = (v: number | null | undefined) => (v == null ? null : Math.round(v));

/** URL d'image exploitable (absolue http/https), sinon null. */
export function imageUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const url = new URL(u, "https://mightpulse.com");
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function heroToObservation(h: MpHero) {
  return {
    heroId: slugify(h.name || String(h.id)) || String(h.id),
    name: h.name,
    rarity: h.quality?.toLowerCase(),
    iconUrl: imageUrl(h.icon),
    level: Math.max(1, h.level || 1),
    stars: Math.max(0, h.stars ?? h.star ?? 0),
    power: big(h.power),
  };
}

/** Joueur « base » (roster, classements, liste) -> observation d'ingestion. */
export function baseToObservation(p: MpPlayerBase, capturedAt = new Date()): PlayerObservationInput {
  return {
    playerId: String(p.governor_id),
    nickname: p.nick_name || String(p.governor_id),
    kingdomId: p.kid,
    capturedAt,
    avatarUrl: imageUrl(p.avatar_url),
    castleLevel: p.town_center_level || null,
    power: big(p.power),
    kills: big(p.kills),
    // undefined = « inconnu » (ne pas effacer) ; null = « sans alliance ».
    alliance: p.alliance === undefined ? undefined : p.alliance ? { tag: p.alliance.abbr, name: p.alliance.name, flagUrl: imageUrl(p.alliance.flag_url) } : null,
  };
}

// Qualité numérique MightPulse -> clé de couleur (5 = « mythic », comme son quality_key).
const QUALITY_KEYS: Record<number, string> = { 1: "common", 2: "uncommon", 3: "rare", 4: "epic", 5: "mythic", 6: "legendary" };

/** Qualité d'un équipement : la source la donne en texte, en nombre ou seulement en palier (« Gold T1 »). */
export function gearTier(g: MpGovGearItem): string {
  if (g.quality_key) return String(g.quality_key).toLowerCase();
  if (typeof g.quality === "string" && g.quality) return g.quality.toLowerCase();
  if (typeof g.quality === "number" && QUALITY_KEYS[g.quality]) return QUALITY_KEYS[g.quality];
  return g.tier != null && g.tier !== "" ? String(g.tier).toLowerCase() : "unknown";
}

/** Profil complet (base + héros + équipement) -> observation d'ingestion. */
export function envelopeToObservation(env: MpPlayerEnvelope): PlayerObservationInput {
  const capturedAt = env.cached_at ? new Date(env.cached_at * 1000) : new Date();
  const obs = baseToObservation(env.player, capturedAt);
  if (env.heroes?.length) {
    // Équipe de défense d'arène : ce n'est pas la puissance héros totale,
    // donc on ne la reporte pas dans heroPower.
    obs.heroes = env.heroes.map(heroToObservation);
  }
  if (env.gov_gear && !env.gov_gear.hidden && env.gov_gear.items.length) {
    obs.gear = env.gov_gear.items.map((g) => ({
      slot: String(g.slot),
      name: g.name ?? null,
      iconUrl: imageUrl(g.icon),
      tier: gearTier(g),
      level: g.strength_level ?? 0,
      stars: g.star ?? 0, // null pour les charmes
      power: big(g.combat ?? g.score),
    }));
  }
  if (env.ranks?.kills != null && obs.kills == null) obs.kills = big(env.ranks.kills);
  return obs;
}
