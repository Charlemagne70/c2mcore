/**
 * Client de l'API publique MightPulse (https://api.mightpulse.com/v1).
 *
 * Quotas (par compte Discord, toutes clés confondues) :
 *   - gratuit : 60 / minute, 5 000 / jour
 *   - Mighty  : 360 / minute, 30 000 / jour (+ endpoints KvK et événements)
 * Chaque réponse comptée renvoie X-RateLimit-Remaining-*. Un nouvel appel
 * sur le même joueur / alliance dans les 10 min est gratuit (X-Free-Followup).
 */

export interface MightPulseConfig {
  apiKey: string;
  baseUrl?: string;
  /** Plafond de requêtes / minute côté client (marge sous la limite serveur). */
  perMinute?: number;
  timeoutMs?: number;
}

export function mightpulseConfigFromEnv(): MightPulseConfig | null {
  const apiKey = process.env.MIGHTPULSE_API_KEY;
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: process.env.MIGHTPULSE_API_URL || "https://api.mightpulse.com/v1",
    perMinute: Number(process.env.MIGHTPULSE_PER_MINUTE) || 300,
  };
}

export class MightPulseError extends Error {
  constructor(
    public status: number,
    public code: string | undefined,
    message: string,
    public retryAfter?: number,
  ) {
    super(message);
  }
}

export interface RateInfo {
  remainingMinute: number | null;
  /** Fin de la minute en cours côté MightPulse (epoch secondes). */
  resetMinute: number | null;
  remainingDay: number | null;
  limitDay: number | null;
  freeFollowup: boolean;
}

// ---- Types des réponses (champs utilisés uniquement) ----

export interface MpAllianceRef {
  aid: number;
  abbr: string;
  name: string;
  flag_url?: string | null;
  /** Rang dans l'alliance (4 = R4). */
  rank?: number | null;
}

export interface MpPlayerBase {
  uid: number;
  governor_id: number;
  nick_name: string;
  kid: number;
  power?: number | null;
  town_center_level?: number | null;
  kills?: number | null;
  avatar_url?: string | null;
  alliance?: MpAllianceRef | null;
  vip?: number | null;
  /** Secondes Unix. */
  last_active_at?: number | null;
  x?: number | null;
  y?: number | null;
  /** Secondes Unix ; null = aucun. */
  shield_endtime?: number | null;
  burn_endtime?: number | null;
}

export interface MpHero {
  id: number | string;
  name: string;
  level: number;
  star?: number;
  stars?: number;
  quality?: string | number | null;
  power?: number | null;
  icon?: string | null;
  position?: number | null;
  skill_levels?: { id: number; level: number }[] | null;
  exclusive_gear_level?: number | null;
  exclusive_gear?: { name?: string | null; level?: number | null } | null;
  gear?: MpHeroGearItem[] | null;
}

export interface MpHeroGearItem {
  eid?: number;
  sid?: number;
  slot: string;
  name?: string | null;
  enhancement_level?: number | null;
  refine_level?: number | null;
  quality_key?: string | number | null;
  /** Pièce passée rouge : son amélioration repart de 100 dans le jeu. */
  red?: boolean | null;
}

export interface MpGovGearItem {
  slot: string | number;
  name?: string;
  /** Nombre (5) dans les réponses réelles ; texte accepté par prudence. */
  quality?: string | number | null;
  quality_key?: string | number | null;
  tier?: number | string;
  star?: number | null;
  strength_level?: number;
  score?: number;
  combat?: number;
  icon?: string | null;
  /** Talismans : code = type × 100 + niveau. */
  gems?: { slot: number; id: number }[] | null;
}

export interface MpPlayerEnvelope {
  ok: boolean;
  governor_id: number;
  fresh: boolean;
  refresh: string;
  retry_after?: number;
  cached_at?: number;
  player: MpPlayerBase;
  heroes?: MpHero[];
  ranks?: {
    power?: number;
    power_rank?: number;
    kills?: number;
    kills_rank?: number;
    leaderboards?: MpLeaderboardEntry[] | null;
  } | null;
  gov_gear?: { hidden: boolean; message?: string; items: MpGovGearItem[] } | null;
}

export interface MpKingdom {
  kid: number;
  name?: string | null;
  player_count?: number;
  active_players?: number;
  active_7d?: number;
  alliance_count?: number;
  opened_on?: string | null;
  power?: number;
  power_gain_7d?: number;
  kills?: number;
  troop_power?: number;
  hero_total?: number;
  building_power?: number;
  research_power?: number;
}

/** Position du joueur dans un classement du jeu, renvoyée avec sa fiche. */
export interface MpLeaderboardEntry {
  name?: string;
  value?: number | null;
  value_label?: string | null;
  kingdom_rank?: number | null;
  rank_type?: number;
}

export interface MpRankRow {
  rank?: number;
  score_label?: string | null;
  hero_name?: string | null;
  governor_id?: number | null;
  uid?: number;
  nick_name?: string;
  avatar_url?: string | null;
  alliance_abbr?: string | null;
  aid?: number;
  abbr?: string;
  name?: string;
  score: number;
}

export interface MpRoster {
  alliance?: { aid: number; name: string; abbr: string; kid: number; power?: number; count?: number; flag_url?: string | null };
  members?: (MpPlayerBase & { alliance_rank?: number })[];
}

export interface MpKingdomEvents {
  ok: boolean;
  kid: number;
  categories?: { name: string; events: { name: string; category?: string; begin_ts: number; end_ts: number }[] }[];
}

export interface MpKvkMatchup {
  kingdom: number;
  /** null : pas d'adversaire cette saison. */
  opponent: number | null;
}

export interface MpKvkMatchups {
  ok: boolean;
  season: number;
  stage?: string;
  matchups?: MpKvkMatchup[];
  pairs?: MpKvkMatchup[];
}

export interface MpKvkScores {
  season: number;
  stage?: string;
  kingdom: number;
  opponent: number;
  score: number;
  opponent_score: number;
  days: { day: number; name: string; status: string; kingdom_score: number; opponent_score: number; begin_ts: number; end_ts: number }[];
}

type Query = Record<string, string | number | boolean | undefined>;

export class MightPulseClient {
  private window: number[] = [];
  /** Requêtes comptées pendant la vie du client (pour le journal SyncRun). */
  public counted = 0;
  public lastRate: RateInfo | null = null;
  /**
   * Site web (par défaut) : une page n'attend jamais un quota épuisé, elle
   * échoue tout de suite et se rabat sur Jeabslist ou les données en base.
   * Worker (false) : patiente, et laisse `minuteHeadroom` requêtes/min au site.
   */
  public interactive = true;
  public minuteHeadroom = Number(process.env.MIGHTPULSE_MINUTE_HEADROOM) || 60;

  constructor(private readonly cfg: MightPulseConfig) {}

  private async throttle() {
    const limit = this.cfg.perMinute ?? 300;
    for (;;) {
      const now = Date.now();
      this.window = this.window.filter((t) => now - t < 60_000);
      // Le quota minute est partagé par tout le compte (site + worker) : on suit
      // aussi le compteur du serveur, pas seulement nos propres appels.
      const r = this.lastRate;
      if (!this.interactive && r?.remainingMinute != null && r.resetMinute && r.remainingMinute <= this.minuteHeadroom) {
        const until = r.resetMinute * 1000 + 250;
        if (until > now) {
          await sleep(Math.min(until - now, 61_000));
          this.lastRate = { ...r, remainingMinute: null };
          continue;
        }
      }
      if (this.window.length < limit) {
        this.window.push(now);
        return;
      }
      await sleep(60_000 - (now - this.window[0]) + 50);
    }
  }

  async get<T>(path: string, query: Query = {}, attempt = 0): Promise<{ data: T; rate: RateInfo; status: number }> {
    await this.throttle();
    const url = new URL((this.cfg.baseUrl ?? "https://api.mightpulse.com/v1") + path);
    for (const [k, v] of Object.entries(query)) if (v !== undefined) url.searchParams.set(k, String(v));

    const ctrl = new AbortController();
    const wait = Number(query.wait ?? 0);
    const timer = setTimeout(() => ctrl.abort(), this.cfg.timeoutMs ?? Math.max(20_000, (wait + 15) * 1000));
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { authorization: `Bearer ${this.cfg.apiKey}`, accept: "application/json" },
        signal: ctrl.signal,
      });
    } catch (e) {
      clearTimeout(timer);
      if (!this.interactive && attempt < 2) {
        await sleep(1500 * (attempt + 1));
        return this.get<T>(path, query, attempt + 1);
      }
      throw e;
    }
    clearTimeout(timer);

    const rate = readRate(res.headers);
    this.lastRate = rate;
    if (!rate.freeFollowup && path !== "/usage") this.counted += 1;

    const retryAfter = Number(res.headers.get("retry-after")) || undefined;
    if (res.status === 429) {
      if (!this.interactive && attempt < 3) {
        await sleep((retryAfter ?? 10) * 1000);
        return this.get<T>(path, query, attempt + 1);
      }
      throw new MightPulseError(429, "rate_limited", "Quota MightPulse dépassé", retryAfter);
    }
    if (res.status >= 500 && attempt < (this.interactive ? 1 : 2)) {
      await sleep(2000 * (attempt + 1));
      return this.get<T>(path, query, attempt + 1);
    }
    const body = (await res.json().catch(() => ({}))) as T & { error?: string; code?: string; message?: string; detail?: unknown };
    if (!res.ok && res.status !== 202) {
      const detail = Array.isArray(body.detail) ? body.detail.map((d: { msg?: string }) => d.msg).filter(Boolean).join(" ; ") : typeof body.detail === "string" ? body.detail : "";
      throw new MightPulseError(res.status, body.code ?? body.error, body.message ?? `HTTP ${res.status}${detail ? ` : ${detail}` : ""} (${path})`, retryAfter);
    }
    return { data: body, rate, status: res.status };
  }

  usage() {
    return this.get<{ ok: boolean; mighty: boolean; daily: { limit: number; used: number; remaining: number } }>("/usage");
  }

  player(id: string, opts: { include?: string; wait?: number; maxAge?: number } = {}) {
    return this.get<MpPlayerEnvelope>(`/players/${encodeURIComponent(id)}`, {
      include: opts.include ?? "base,heroes,ranks,gov_gear",
      wait: opts.wait,
      max_age: opts.maxAge,
    });
  }

  players(ids: string[], opts: { include?: string; maxAge?: number } = {}) {
    return this.get<{ players: MpPlayerEnvelope[]; not_found?: number[]; pending?: unknown[] }>("/players", {
      ids: ids.join(","),
      include: opts.include ?? "base",
      max_age: opts.maxAge,
    });
  }

  alliance(kid: number, tag: string, opts: { include?: string; wait?: number; maxAge?: number } = {}) {
    return this.get<MpRoster>(`/alliances/${kid}/${encodeURIComponent(tag)}`, {
      include: opts.include ?? "info,members_base",
      wait: opts.wait,
      max_age: opts.maxAge,
    });
  }

  kingdoms(page = 1, size = 96) {
    return this.get<{ kingdoms?: MpKingdom[]; items?: MpKingdom[]; total?: number; pages?: number }>("/kingdoms", { page, size });
  }

  kingdom(kid: number) {
    return this.get<{ kingdom?: MpKingdom } & MpKingdom>(`/kingdoms/${kid}`);
  }

  /** Fiche royaume avec tous ses classements (top 100) : une seule requête. */
  kingdomBoards(kid: number, limit = 100) {
    return this.get<Record<string, unknown>>(`/kingdoms/${kid}`, { include: "boards", limit });
  }

  kingdomRanks(kid: number, board = "personal_power", limit = 100) {
    return this.get<{ rows?: MpRankRow[]; ranks?: MpRankRow[]; boards?: { key?: string; rows?: MpRankRow[] }[] }>(`/kingdoms/${kid}/ranks`, { board, limit });
  }

  // ---- Mighty uniquement ----
  /** Calendrier d'événements du royaume (mis en cache par MightPulse jusqu'à 00:00 UTC). */
  kingdomEvents(kid: number) {
    return this.get<MpKingdomEvents>(`/kingdoms/${kid}/events`);
  }

  kvkMatchups() {
    return this.get<MpKvkMatchups>("/kvk/matchups");
  }

  kvkScores(kid: number) {
    return this.get<MpKvkScores>(`/kingdoms/${kid}/kvk/scores`);
  }
}

function readRate(h: Headers): RateInfo {
  const num = (k: string) => (h.get(k) != null ? Number(h.get(k)) : null);
  return {
    remainingMinute: num("x-ratelimit-remaining-minute"),
    resetMinute: num("x-ratelimit-reset-minute"),
    remainingDay: num("x-ratelimit-remaining-day"),
    limitDay: num("x-ratelimit-limit-day"),
    freeFollowup: h.get("x-free-followup") === "1",
  };
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Lignes d'un classement : `boards[].rows` (réponse réelle) ou `rows` / `ranks` à plat. */
export function rankRows(body: { rows?: MpRankRow[]; ranks?: MpRankRow[]; boards?: { key?: string; rows?: MpRankRow[] }[] }, board?: string): MpRankRow[] {
  if (Array.isArray(body.boards) && body.boards.length) {
    const b = body.boards.find((x) => x.key === board) ?? body.boards[0];
    return b.rows ?? [];
  }
  return body.rows ?? body.ranks ?? [];
}

/**
 * Un classement précis dans une réponse `include=boards`, sans repli sur un
 * autre tableau (contrairement à `rankRows`). Accepte une liste de tableaux
 * identifiés par key/board/slug/type/name, ou un objet indexé par slug.
 * `undefined` si le tableau est absent.
 */
export function findBoard(body: unknown, slug: string): MpRankRow[] | undefined {
  const root = (body as { kingdom?: unknown })?.kingdom && typeof (body as { kingdom?: unknown }).kingdom === "object" && (body as { boards?: unknown }).boards === undefined
    ? (body as { kingdom: Record<string, unknown> }).kingdom
    : (body as Record<string, unknown>);
  const boards = root?.boards;
  const rowsOf = (b: unknown): MpRankRow[] | undefined =>
    Array.isArray(b) ? (b as MpRankRow[]) : b && typeof b === "object" ? ((b as { rows?: MpRankRow[] }).rows ?? (b as { ranks?: MpRankRow[] }).ranks) : undefined;
  if (Array.isArray(boards)) {
    const hit = boards.find((x) => x && [x.key, x.board, x.slug, x.type, x.name].includes(slug));
    return hit ? rowsOf(hit) : undefined;
  }
  if (boards && typeof boards === "object") return rowsOf((boards as Record<string, unknown>)[slug]);
  return undefined;
}

/** Tous les tableaux d'une réponse `include=boards`, avec leur clé. */
export function allBoards(body: unknown): { key: string; rows: MpRankRow[] }[] {
  const root = (body as { kingdom?: unknown })?.kingdom && typeof (body as { kingdom?: unknown }).kingdom === "object" && (body as { boards?: unknown }).boards === undefined
    ? (body as { kingdom: Record<string, unknown> }).kingdom
    : (body as Record<string, unknown>);
  const boards = root?.boards;
  const out: { key: string; rows: MpRankRow[] }[] = [];
  const push = (key: unknown, b: unknown) => {
    const rows = Array.isArray(b) ? b : (b as { rows?: unknown })?.rows;
    if (typeof key === "string" && Array.isArray(rows)) out.push({ key, rows: rows as MpRankRow[] });
  };
  if (Array.isArray(boards)) for (const b of boards) push(b?.key ?? b?.board ?? b?.slug, b);
  else if (boards && typeof boards === "object") for (const [k, b] of Object.entries(boards)) push(k, b);
  return out;
}

/** Noms des tableaux présents (journal de diagnostic). */
export function boardNames(body: unknown): string[] {
  const b = (body as { boards?: unknown; kingdom?: { boards?: unknown } })?.boards ?? (body as { kingdom?: { boards?: unknown } })?.kingdom?.boards;
  if (Array.isArray(b)) return b.map((x) => String(x?.key ?? x?.board ?? x?.slug ?? x?.type ?? x?.name ?? "?"));
  if (b && typeof b === "object") return Object.keys(b);
  return [];
}

/** Les listes MightPulse arrivent sous des clés variables selon l'endpoint. */
export function listOf<T>(body: Record<string, unknown>, ...keys: string[]): T[] {
  for (const k of keys) if (Array.isArray(body[k])) return body[k] as T[];
  return [];
}
