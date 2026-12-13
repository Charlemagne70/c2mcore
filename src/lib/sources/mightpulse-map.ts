import { BOARD_BY_KEY, BOARD_BY_TYPE } from "@/lib/boards";
import type { PlayerObservationInput, RankObservation } from "@/lib/ingest/schema";
import { allBoards, type MpGovGearItem, type MpHero, type MpPlayerBase, type MpPlayerEnvelope } from "./mightpulse";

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

/**
 * Classements `include=boards` d'un royaume -> positions par joueur
 * (tableaux d'alliances et inconnus ignorés).
 */
export function boardsToRanks(body: unknown, kingdomId: number) {
  const out: (RankObservation & { playerId: string; kingdomId: number })[] = [];
  for (const { key, rows } of allBoards(body)) {
    if (!BOARD_BY_KEY.has(key)) continue;
    for (const r of rows) {
      if (!r.governor_id || r.score == null) continue;
      out.push({
        playerId: String(r.governor_id),
        kingdomId,
        board: key,
        rank: r.rank && r.rank > 0 ? r.rank : null,
        score: BigInt(Math.round(r.score)),
        scoreLabel: r.score_label ?? null,
        heroName: r.hero_name ?? null,
      });
    }
  }
  return out;
}

/** Image d'une pièce d'équipement de héros, d'après son ID du jeu. */
export function gearIconUrl(eid: number): string | null {
  return Number.isInteger(eid) && eid > 0 ? imageUrl(`/assets/icons/equipment_icon_${eid}.png`) : null;
}

/** Image de l'arme exclusive d'un héros : ID = 1 000 000 + ID du héros (50034 -> 1050034). */
export function exclusiveIconUrl(heroIcon: string | null | undefined): string | null {
  const gid = heroIcon?.match(/hero_headpic_(\d+)\./)?.[1];
  return gid ? gearIconUrl(1_000_000 + Number(gid)) : null;
}

/** Image d'un talisman serti, d'après son code (222 = cavalerie niv. 22). */
export function charmIconUrl(code: number): string | null {
  return Number.isInteger(code) && code > 0 ? imageUrl(`/static/charms/${code}.webp`) : null;
}

export function heroToObservation(h: MpHero) {
  return {
    heroId: slugify(h.name || String(h.id)) || String(h.id),
    name: h.name,
    rarity: qualityKey(h.quality),
    iconUrl: imageUrl(h.icon),
    level: Math.max(1, h.level || 1),
    stars: Math.max(0, h.stars ?? h.star ?? 0),
    power: big(h.power),
    position: h.position ?? undefined,
    skillLevels: h.skill_levels?.map((s) => Math.max(0, s.level ?? 0)),
    exclusive:
      h.exclusive_gear || h.exclusive_gear_level != null
        ? { name: h.exclusive_gear?.name ?? null, level: Math.max(0, h.exclusive_gear?.level ?? h.exclusive_gear_level ?? 0) }
        : undefined,
    gear: h.gear
      ? [...h.gear]
          .sort((a, b) => (a.sid ?? 0) - (b.sid ?? 0))
          .map((g) => ({
            slot: String(g.slot),
            name: g.name ?? null,
            level: Math.max(0, g.enhancement_level ?? 0),
            refine: Math.max(0, g.refine_level ?? 0),
            // « legendary » côté source = pièce rouge ; « mythic » = dorée.
            quality: g.red ? "red" : (qualityKey(g.quality_key) ?? null),
            iconUrl: g.eid ? gearIconUrl(g.eid) : null,
          }))
      : undefined,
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
    vip: p.vip ?? undefined,
    allianceRank: p.alliance?.rank && p.alliance.rank >= 1 && p.alliance.rank <= 5 ? p.alliance.rank : undefined,
    lastActiveAt: p.last_active_at ? new Date(p.last_active_at * 1000) : undefined,
    ...(typeof p.x === "number" && typeof p.y === "number" && p.x >= 0 && p.y >= 0 ? { x: Math.round(p.x), y: Math.round(p.y) } : {}),
    ...("shield_endtime" in p ? { shieldEndsAt: p.shield_endtime ? new Date(p.shield_endtime * 1000) : null } : {}),
    ...("burn_endtime" in p ? { burnEndsAt: p.burn_endtime ? new Date(p.burn_endtime * 1000) : null } : {}),
    // undefined = « inconnu » (ne pas effacer) ; null = « sans alliance ».
    alliance: p.alliance === undefined ? undefined : p.alliance ? { tag: p.alliance.abbr, name: p.alliance.name, flagUrl: imageUrl(p.alliance.flag_url) } : null,
  };
}

// Qualité numérique MightPulse -> clé de couleur (5 = « mythic », comme son quality_key).
const QUALITY_KEYS: Record<number, string> = { 1: "common", 2: "uncommon", 3: "rare", 4: "epic", 5: "mythic", 6: "legendary" };

/** Qualité donnée tantôt en texte (« Mythic »), tantôt en nombre (5) : toujours une clé en minuscules. */
export function qualityKey(q: unknown): string | undefined {
  if (typeof q === "string" && q) return q.toLowerCase();
  if (typeof q === "number") return QUALITY_KEYS[q] ?? String(q);
  return undefined;
}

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
  if (env.gov_gear) obs.govGearHidden = !!env.gov_gear.hidden;
  if (env.gov_gear && !env.gov_gear.hidden && env.gov_gear.items.length) {
    obs.gear = env.gov_gear.items.map((g) => ({
      slot: String(g.slot),
      name: g.name ?? null,
      iconUrl: imageUrl(g.icon),
      // Libellé du jeu (« Red T6 ») quand la source le donne : couleur + palier.
      tier: typeof g.tier === "string" && /^[a-z]+\s*t\d+$/i.test(g.tier.trim()) ? g.tier.trim().toLowerCase() : gearTier(g),
      level: g.strength_level ?? 0,
      stars: g.star ?? 0, // null pour les charmes
      power: big(g.combat ?? g.score),
      ...(g.gems ? { charms: [...g.gems].sort((a, b) => a.slot - b.slot).map((c) => Math.max(0, c.id ?? 0)) } : {}),
    }));
  }
  if (env.ranks?.kills != null && obs.kills == null) obs.kills = big(env.ranks.kills);
  const ranks = (env.ranks?.leaderboards ?? []).flatMap((l) => {
    const board = l.rank_type != null ? BOARD_BY_TYPE.get(l.rank_type) : undefined;
    if (!board) return [];
    return [{ board: board.key, rank: l.kingdom_rank && l.kingdom_rank > 0 ? l.kingdom_rank : null, score: big(l.value), scoreLabel: l.value_label ?? null }];
  });
  if (ranks.length) obs.ranks = ranks;
  return obs;
}
