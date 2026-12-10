import type { PlayerObservationInput } from "@/lib/ingest/schema";
import type { JlKingdom, JlPlayer, JlWarRecord } from "./jeabslist";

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

/**
 * Joueur Jeabslist -> observation d'ingestion. `alliances` (abréviation -> nom)
 * sert aux lignes de classement, qui ne donnent que l'abréviation.
 * Renvoie null si l'ID ou le royaume manquent.
 */
export function jlPlayerToObservation(
  p: JlPlayer,
  opts: { kingdomId?: number; alliances?: Map<string, string>; capturedAt?: Date } = {},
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
  };
}

/** Total d'une statistique de royaume (ex. "power" = somme du top 100). */
export function jlKingdomStat(k: JlKingdom, key: string): number | null {
  const s = k.stats?.find((x) => x.key === key);
  return s && Number.isFinite(s.total) ? s.total : null;
}

/**
 * Vainqueur réel (bataille) d'un KvK entre `kid` et `opponent` autour de la
 * date `around` (début de saison) : cherche dans le palmarès Jeabslist un
 * match décidé contre cet adversaire, entre 3 jours avant et 21 jours après.
 */
export function jlFindKvkWinner(record: JlWarRecord, opponent: number, around: Date): number | null {
  const from = around.getTime() - 3 * 86_400_000;
  const to = around.getTime() + 21 * 86_400_000;
  for (const m of record.matches ?? []) {
    const t = m.ts ? m.ts * 1000 : Date.parse(m.date);
    if (m.opponent_kingdom_id !== opponent || !m.decided || !(t >= from && t <= to)) continue;
    if (m.battle_winner) return m.battle_winner;
  }
  return null;
}
