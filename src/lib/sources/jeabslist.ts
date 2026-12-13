/**
 * Client Jeabslist (https://jeabslist.com), seconde source après MightPulse.
 *
 * Jeabslist expose ses données comme des outils MCP : chaque appel est un
 * POST JSON-RPC `tools/call` sur JEABSLIST_MCP_URL. Une clé de test donne
 * 50 appels / minute et 1 000 / jour : on garde une marge (45 / 900 par défaut)
 * et le compteur du jour est stocké en base (ApiUsage) pour être partagé entre
 * le site et le worker, et survivre aux redémarrages.
 *
 * Clé Ultra : 160 000 appels / jour (180 / min) pour les outils classiques, et
 * les outils Ultra (players_batch…), comptés eux aussi dans ApiUsage par prudence.
 */
import { prisma } from "@/lib/db";

export interface JeabslistConfig {
  apiKey: string;
  url: string;
  perMinute: number;
  perDay: number;
  /** Appels du jour que la synchro de fond ne consomme jamais (gardés pour les visiteurs). */
  onDemandReserve: number;
  timeoutMs?: number;
}

export function jeabslistConfigFromEnv(): JeabslistConfig | null {
  const apiKey = process.env.JEABSLIST_API_KEY;
  if (!apiKey) return null;
  return {
    apiKey,
    url: process.env.JEABSLIST_MCP_URL || "https://jeabslist.com/api/v1/mcp",
    perMinute: Number(process.env.JEABSLIST_PER_MINUTE) || 45,
    perDay: Number(process.env.JEABSLIST_PER_DAY) || 900,
    onDemandReserve: Number(process.env.JEABSLIST_ON_DEMAND_RESERVE) || 200,
  };
}

export class JeabslistError extends Error {
  constructor(
    public status: number,
    public code: "not_found" | "quota" | "rate" | "upstream" | "tool",
    message: string,
  ) {
    super(message);
  }
}

// ---- Types des réponses (champs utilisés uniquement) ----

export interface JlAllianceRef {
  id: number;
  abbr: string;
  name: string;
}

export interface JlPlayer {
  id: string;
  name: string;
  avatar_url?: string | null;
  kingdom?: number;
  kid?: number;
  town_hall_level?: number | null;
  power?: number | null;
  kills?: number | null;
  alliance?: JlAllianceRef | null;
  alliance_abbr?: string | null;
  updated_at?: string | null;
  vip?: number | null;
  /** Équipe de défense, renvoyée par get_player (et get_player_hero_gear). */
  hero_gear?: { heroes?: JlHero[] | null } | null;
  /** Apparences équipées ({ skintype, id, expire_ts }) et niveaux des troupes. */
  decorations?: unknown;
  troops_unlocked?: unknown;
}

/** Relevé de l'historique d'un joueur (get_player_history), du plus récent au plus ancien. */
export interface JlHistoryEntry {
  recorded_at: string;
  name?: string | null;
  kingdom?: number | null;
  town_hall_level?: number | null;
  power?: number | null;
  kills?: number | null;
  alliance?: { id?: number; abbr?: string | null; name?: string | null } | null;
}

export interface JlHero {
  id: number;
  lv?: number | null;
  training_lev?: number | null;
  /** Progression en sous-paliers : 6 par étoile (30 = 5 étoiles). */
  star?: number | null;
  pos?: number | null;
  skills?: { id: number; level?: number | null }[] | null;
  exclusive_equip?: number | null;
  exclusive_equip_lv?: number | null;
  /** Équipement : eid = pièce, sid = emplacement (1-4), slv = amélioration, rlv = raffinage. */
  equipment?: { eid: number; sid?: number | null; slv?: number | null; rlv?: number | null }[] | null;
}

/** Pièce d'équipement du gouverneur, décodée par la source (emplacement 1 à 6). */
export interface JlLordEquipment {
  decoded?: {
    slot?: number | null;
    level?: number | null;
    rarity?: string | null;
    tier?: number | null;
    stars?: number | null;
    charms?: { socket?: number | null; id?: number | null; empty?: boolean | null }[] | null;
  } | null;
}

/** Héros et équipement d'un gouverneur (get_player_hero_gear). */
export interface JlHeroGear {
  player_id: string;
  heroes?: JlHero[] | null;
  extras?: {
    lord_equipment?: JlLordEquipment[] | null;
    /** "battle_report" : relevé dans un rapport de combat partagé (profil masqué). */
    lord_equipment_source?: string | null;
    lord_equipment_captured_at?: string | null;
    skins?: unknown;
  } | null;
  battle_record?: unknown;
  troops_unlocked?: unknown;
  fetched_at?: string | null;
}

export interface JlKingdomAlliance {
  id: number;
  abbr: string;
  name: string;
  power?: number | null;
  member_count?: number | null;
  member_ids?: string[];
}

export interface JlKingdom {
  kid: number;
  grade?: string;
  stats?: { key: string; total: number; player_count?: number; rank?: number; out_of?: number }[];
  top_players?: JlPlayer[];
  alliances?: JlKingdomAlliance[];
  tracked_players?: number;
}

export interface JlTransferGroups {
  event?: number;
  event_date?: string;
  window?: { from?: string; to?: string } | null;
  groups?: {
    group: number;
    min_kingdom: number;
    max_kingdom: number;
    label?: string;
    kingdoms?: number;
    transfers_in?: number;
    power_cap?: { ordinary?: number | null; leading?: number | null; tier?: string | null } | null;
    rating?: { status?: string; standard_points?: number | null } | null;
  }[];
  events?: { event_number: number; event_date: string; total_groups?: number; is_announced?: boolean; active?: boolean; upcoming?: boolean }[];
}

export interface JlTransferGroup {
  event?: number;
  group?: { group: number };
  kingdoms?: { kid: number; transfer_top100?: number | null; transfer_rank100?: number | null; transfer_group_rank?: number | null; leading?: unknown }[];
}

export interface JlForecast {
  ready?: boolean;
  kid?: number;
  /** Saison à venir. */
  season?: number;
  next_battle_at?: number;
  draw_expected_at?: number;
}

export interface JlCalendar {
  kid?: number;
  sections?: { key: string; name: string }[];
  activities?: { id: number; name: string; section: string; begin_ts: number; end_ts: number }[];
}

export interface JlWarRecord {
  kingdom_id: number;
  matches?: {
    ts: number;
    date: string;
    opponent_kingdom_id: number;
    decided: boolean;
    battle_winner?: number | null;
    prep_winner?: number | null;
    /** Issue vue du royaume interrogé : conquered, defended, lost, repelled. */
    outcome?: string | null;
  }[];
}

type Priority = "on-demand" | "background";

export interface JlIslandBonus {
  id: number;
  name?: string;
  value: number;
  percent?: boolean;
}

export interface JlIsland {
  player_id: string;
  captured_at?: string;
  likes?: number;
  prosperity?: number;
  bonuses?: JlIslandBonus[];
  placed_objects?: number;
  image_hash?: string;
  image_url?: string;
  rendered_at?: string;
  stale?: boolean;
  refreshing?: boolean;
}

export class JeabslistClient {
  private window: number[] = [];
  private rpcId = 0;
  /** Appels faits pendant la vie du client (pour le journal SyncRun). */
  public counted = 0;

  constructor(private readonly cfg: JeabslistConfig) {}

  get limits() {
    return { perDay: this.cfg.perDay, reserve: this.cfg.onDemandReserve };
  }

  /** Appels déjà consommés aujourd'hui (UTC), tous process confondus. */
  async usedToday(): Promise<number> {
    const row = await prisma.apiUsage.findUnique({ where: { source_day: { source: "JEABSLIST", day: today() } } });
    return row?.calls ?? 0;
  }

  /** Réserve un appel dans le quota du jour ; false si la limite (selon la priorité) est atteinte. */
  private async reserve(priority: Priority): Promise<boolean> {
    const limit = priority === "background" ? this.cfg.perDay - this.cfg.onDemandReserve : this.cfg.perDay;
    const rows = await prisma.$queryRaw<{ calls: number }[]>`
      INSERT INTO "ApiUsage" ("source", "day", "calls") VALUES ('JEABSLIST', ${today()}, 1)
      ON CONFLICT ("source", "day") DO UPDATE SET "calls" = "ApiUsage"."calls" + 1
      WHERE "ApiUsage"."calls" < ${limit}
      RETURNING "calls"`;
    return rows.length > 0;
  }

  private async throttle(priority: Priority) {
    for (;;) {
      const now = Date.now();
      this.window = this.window.filter((t) => now - t < 60_000);
      // Le fond s'arrête un peu avant la limite pour laisser passer les visiteurs.
      const limit = priority === "background" ? Math.max(1, this.cfg.perMinute - 10) : this.cfg.perMinute;
      if (this.window.length < limit) {
        this.window.push(now);
        return;
      }
      await sleep(60_000 - (now - this.window[0]) + 50);
    }
  }

  async call<T>(tool: string, args: Record<string, unknown>, priority: Priority = "on-demand", opts: { ultra?: boolean } = {}): Promise<T> {
    await this.throttle(priority);
    // Tout appel compte dans le budget du jour, outils Ultra compris : la doc
    // Jeabslist les range dans le même budget, et la synchro de fond s'arrête
    // ainsi toujours avant la réserve des visiteurs.
    if (!(await this.reserve(priority))) throw new JeabslistError(429, "quota", "Quota Jeabslist du jour atteint");
    this.counted += 1;

    for (let attempt = 0; ; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.cfg.timeoutMs ?? 40_000);
      let res: Response;
      try {
        res = await fetch(this.cfg.url, {
          method: "POST",
          headers: {
            authorization: `Bearer ${this.cfg.apiKey}`,
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            "mcp-protocol-version": "2025-03-26",
            "user-agent": "C2MCore (Kingshot community tracker)",
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: ++this.rpcId, method: "tools/call", params: { name: tool, arguments: args } }),
          signal: ctrl.signal,
        });
      } catch (e) {
        throw new JeabslistError(0, "upstream", `Jeabslist injoignable : ${(e as Error).message}`);
      } finally {
        clearTimeout(timer);
      }
      const text = await res.text();
      if (res.status === 429 || /HTTP 429/.test(text.slice(0, 400))) {
        // Trop rapide (rate_limited) : on patiente et on réessaie ; sinon quota épuisé.
        if (/rate_limited/.test(text)) {
          if (attempt < 4) {
            const wait = Number(res.headers.get("retry-after")) || Number(text.match(/retry after (\d+)/)?.[1]) || 5;
            await sleep(Math.min(60, wait) * 1000 + 250);
            continue;
          }
          // Toujours trop rapide après 4 essais : passager, ce n'est pas le quota du jour.
          throw new JeabslistError(429, "rate", "Jeabslist : trop de requêtes à la minute");
        }
        throw new JeabslistError(429, "quota", opts.ultra ? "Quota Ultra Jeabslist du jour atteint" : "Jeabslist : trop de requêtes");
      }
      if (!res.ok) {
        // Panne passagère côté Jeabslist : deux nouveaux essais espacés.
        if ([502, 503, 504].includes(res.status) && attempt < 2) {
          await sleep(attempt === 0 ? 3_000 : 10_000);
          continue;
        }
        throw new JeabslistError(res.status, "upstream", `Jeabslist HTTP ${res.status}`);
      }
      return parseToolReply<T>(text);
    }
  }

  player(id: string, priority?: Priority, opts: { cached?: boolean } = {}) {
    return this.call<JlPlayer>("get_player", { id, cached: opts.cached ?? false }, priority);
  }

  history(id: string, opts: { since?: number; priority?: Priority } = {}) {
    return this.call<{ history?: JlHistoryEntry[]; has_more?: boolean }>(
      "get_player_history",
      { id, limit: 500, ...(opts.since ? { since: opts.since } : {}) },
      opts.priority,
    );
  }

  kingdom(kid: number, priority?: Priority) {
    return this.call<JlKingdom>("get_kingdom", { kid, include_member_ids: true }, priority);
  }

  transferGroups(priority?: Priority) {
    return this.call<JlTransferGroups>("get_transfer_groups", {}, priority);
  }

  /** [Premium] Royaumes d'un groupe de transfert : Transfer Score du top 100 et rangs. */
  transferGroup(group: number, priority?: Priority) {
    return this.call<JlTransferGroup>("get_transfer_group", { group }, priority);
  }

  warRecord(kid: number, priority?: Priority) {
    return this.call<JlWarRecord>("get_kingdom_war_record", { kid }, priority);
  }

  forecast(kid: number, priority?: Priority) {
    return this.call<JlForecast>("get_war_forecast", { kid }, priority);
  }

  /** [Ultra] Jusqu'à 50 joueurs en un appel (lecture stockée). */
  /** Héros équipés, relus dans le jeu (live) ou stockés (cached). */
  heroGear(id: string, priority?: Priority, opts: { cached?: boolean } = {}) {
    return this.call<JlHeroGear>("get_player_hero_gear", { id, cached: opts.cached ?? false }, priority);
  }

  /**
   * Demande un rendu à jour de l'île : 202 tant que le rendu est en file ou en
   * cours (retry_after_sec), 200 avec image_hash quand l'image est prête.
   */
  async islandRender(id: string): Promise<{ ready: boolean; status: string; imageHash: string | null; renderedAt: string | null; retryAfter: number }> {
    const origin = new URL(this.cfg.url).origin;
    const res = await fetch(`${origin}/api/v1/players/${encodeURIComponent(id)}/island/render`, {
      method: "POST",
      headers: { authorization: `Bearer ${this.cfg.apiKey}`, "content-type": "application/json", "user-agent": "C2MCore (Kingshot community tracker)" },
      signal: AbortSignal.timeout(20_000),
    });
    const body = (await res.json().catch(() => ({}))) as { status?: string; image_hash?: string; rendered_at?: string; retry_after_sec?: number };
    if (res.status === 404) throw new JeabslistError(404, "not_found", "Île introuvable");
    if (res.status === 429) throw new JeabslistError(429, "quota", "Rendus d'île : limite atteinte");
    if (!res.ok && res.status !== 202) throw new JeabslistError(res.status, "upstream", `Rendu d'île : HTTP ${res.status}`);
    const hash = typeof body.image_hash === "string" && /^[0-9a-f]{64}$/.test(body.image_hash) ? body.image_hash : null;
    return {
      ready: res.status === 200 && !!hash,
      status: body.status ?? (res.status === 200 ? "ready" : "rendering"),
      imageHash: hash,
      renderedAt: body.rendered_at ?? null,
      retryAfter: Math.min(30, Math.max(3, Number(body.retry_after_sec) || 10)),
    };
  }

  /** Image d'une île (WebP), servie par la source avec la clé de l'API. */
  async islandImage(id: string, hash: string): Promise<{ body: ArrayBuffer; type: string } | null> {
    const origin = new URL(this.cfg.url).origin;
    const res = await fetch(`${origin}/api/v1/players/${encodeURIComponent(id)}/island/${encodeURIComponent(hash)}.png`, {
      headers: { authorization: `Bearer ${this.cfg.apiKey}`, "user-agent": "C2MCore (Kingshot community tracker)" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    return { body: await res.arrayBuffer(), type: res.headers.get("content-type") ?? "image/webp" };
  }

  /** Île d'un joueur. `cached: true` : 404 si l'île n'a jamais été visitée. */
  island(id: string, priority?: Priority, opts: { cached?: boolean } = {}) {
    return this.call<JlIsland>("get_island", { id, cached: opts.cached ?? false }, priority);
  }

  playersBatch(ids: string[], priority?: Priority) {
    return this.call<{ players?: JlPlayer[]; missing?: string[] }>("players_batch", { ids: ids.slice(0, 50) }, priority, { ultra: true });
  }

  calendar(kid: number, priority?: Priority) {
    return this.call<JlCalendar>("get_kingdom_calendar", { kid }, priority);
  }
}

/**
 * Décode la réponse JSON-RPC d'un outil MCP (JSON simple ou flux SSE à un
 * événement) et renvoie son contenu structuré.
 */
export function parseToolReply<T>(raw: string): T {
  let text = raw.trim();
  if (text.startsWith("event:") || text.startsWith("data:")) {
    text = text
      .split("\n")
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trim())
      .join("");
  }
  let reply: { error?: { message?: string }; result?: { isError?: boolean; structuredContent?: unknown; content?: { type: string; text?: string }[] } };
  try {
    reply = JSON.parse(text);
  } catch {
    throw new JeabslistError(502, "upstream", "Réponse Jeabslist illisible");
  }
  if (reply.error) throw new JeabslistError(502, "tool", reply.error.message ?? "Erreur MCP Jeabslist");
  const result = reply.result ?? {};
  const texts = (result.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "");
  if (result.isError) {
    const msg = texts.join(" ") || "Échec de l'outil Jeabslist";
    const notFound = /not[ _]?found|introuvable|404/i.test(msg);
    throw new JeabslistError(notFound ? 404 : 502, notFound ? "not_found" : "tool", msg);
  }
  if (result.structuredContent != null) return result.structuredContent as T;
  if (texts.length === 1) {
    try {
      return JSON.parse(texts[0]) as T;
    } catch {
      /* texte libre : renvoyé tel quel ci-dessous */
    }
  }
  return result as T;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
