import { z } from "zod";
import { makeT, msg, type T } from "@/i18n/translate";

/**
 * Simulateur de combat : saisie validée, requête envoyée à la source et
 * lecture du résultat pour l'affichage.
 */

export const TROOP_TYPES = ["infantry", "cavalry", "archer"] as const;
export type TroopType = (typeof TROOP_TYPES)[number];
export const TROOP_FR: Record<TroopType, string> = { infantry: msg("Infanterie"), cavalry: msg("Cavalerie"), archer: msg("Archers") };
export const STATS = ["attack", "defense", "lethality", "health"] as const;
export const STAT_FR: Record<(typeof STATS)[number], string> = { attack: msg("Attaque"), defense: msg("Défense"), lethality: msg("Létalité"), health: msg("PV") };

/** Combats par simulation : au-delà de 100, la source compte une simulation « lourde » (limite plus basse). */
export const SIM_RUNS = 100;

const BATTLE_FR: Record<string, string> = {
  city: msg("Attaque de ville"),
  camp: msg("Attaque de camp"),
  gatherer: msg("Attaque de récolteur"),
  alliance_building: msg("Bâtiment d'alliance"),
  minor_fort: msg("Petit fort"),
  major_fort: msg("Grand fort"),
  fort_1: msg("Fort niveau 1"),
  fort_2: msg("Fort niveau 2"),
  fort_3: msg("Fort niveau 3"),
  fort_4: msg("Fort niveau 4"),
  tower: msg("Tour"),
  capital: msg("Capitale"),
  event_city: msg("Ville d'événement"),
  event_building: msg("Bâtiment d'événement"),
  event_tower: msg("Tour d'événement"),
  event_capital: msg("Capitale d'événement"),
  supremacy_city: msg("Ville de suprématie"),
};

/** Nom français d'un type de combat (« _war » = saison de guerre). */
export function battleLabel(key: string, fallback?: string, t: T = makeT({})): string {
  const war = key.endsWith("_war");
  const base = BATTLE_FR[war ? key.slice(0, -4) : key];
  if (!base) return fallback ?? key;
  return war ? t("{base} · saison de guerre", { base: t(base) }) : t(base);
}

/* ── Catalogue ───────────────────────────────────────────────────────── */

export interface SimCatalog {
  battles: { key: string; label: string; rally: boolean }[];
  heroes: { name: string; troop: TroopType | null; rarity: string | null; generation: number | null }[];
  tiers: { min: number; max: number };
  tg: { min: number; max: number };
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

export function readCatalog(raw: unknown): SimCatalog {
  const d = obj(raw);
  const t = obj(d.troops);
  return {
    battles: arr(d.battles)
      .map(obj)
      .flatMap((b) => (typeof b.key === "string" ? [{ key: b.key, label: battleLabel(b.key, typeof b.label === "string" ? b.label : undefined), rally: b.kind === "rally" }] : [])),
    heroes: arr(d.heroes)
      .map(obj)
      .flatMap((h) =>
        typeof h.name === "string"
          ? [{
              name: h.name,
              troop: (TROOP_TYPES as readonly string[]).includes(h.troop as string) ? (h.troop as TroopType) : null,
              rarity: typeof h.rarity === "string" ? h.rarity : null,
              generation: typeof h.generation === "number" ? h.generation : null,
            }]
          : [],
      )
      .sort((a, b) => (b.generation ?? 0) - (a.generation ?? 0) || a.name.localeCompare(b.name)),
    tiers: { min: num(obj(t.tiers).min, 1), max: num(obj(t.tiers).max, 11) },
    tg: { min: num(obj(t.tg).min, 0), max: num(obj(t.tg).max, 10) },
  };
}

/* ── Saisie ──────────────────────────────────────────────────────────── */

const statBlock = z.object({
  attack: z.number().min(0).max(10_000),
  defense: z.number().min(0).max(10_000),
  lethality: z.number().min(0).max(10_000),
  health: z.number().min(0).max(10_000),
});

const side = z.object({
  troops: z
    .array(z.object({ type: z.enum(TROOP_TYPES), tier: z.number().int().min(1).max(11), tg: z.number().int().min(0).max(10), count: z.number().int().min(0).max(50_000_000) }))
    .max(3),
  heroes: z.array(z.string().min(1).max(40)).max(3),
  /** Bonus finaux en % par type de troupe (comme l'écran « Bonus » du jeu) ; absent = bonus du compte non renseignés. */
  bonus: z.object({ infantry: statBlock, cavalry: statBlock, archer: statBlock }).nullable(),
});

export const simInput = z.object({ battle: z.string().regex(/^[a-z0-9_]{1,40}$/), attacker: side, defender: side });
export type SimInput = z.infer<typeof simInput>;
export type SimSide = z.infer<typeof side>;

/** Requête de la source pour une saisie validée (troupes à 0 retirées, une ligne par type). */
export function buildSimRequest(input: SimInput, rally: boolean) {
  const toSide = (s: SimSide) => {
    const seen = new Set<string>();
    return {
      troops: s.troops.filter((t) => t.count > 0 && !seen.has(t.type) && seen.add(t.type)),
      heroes: [...new Set(s.heroes)],
      ...(s.bonus ? { bonus: { mode: "manual", final: s.bonus } } : {}),
    };
  };
  return { battle: input.battle, runs: SIM_RUNS, rally, attacker: toSide(input.attacker), defender: toSide(input.defender) };
}

/* ── Résultat ────────────────────────────────────────────────────────── */

export interface SideResult {
  troops: number;
  lost: number;
  survivors: number;
  kills: number | null;
  severe: number | null;
  minor: number | null;
  /** Pertes sur 100 combats : 10e, médiane et 90e centile. */
  lostRange: { p10: number; median: number; p90: number } | null;
  byType: { type: TroopType; troops: number; lost: number; survivors: number; kills: number | null }[];
}

export interface SimResult {
  winner: "attacker" | "defender" | "draw" | null;
  chance: { attacker: number; defender: number; draw: number };
  runs: number;
  rounds: { median: number | null; min: number | null; max: number | null };
  attacker: SideResult;
  defender: SideResult;
  notes: string[];
}

const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function readSide(exp: unknown, lost: unknown): SideResult {
  const e = obj(exp);
  const l = obj(lost);
  return {
    troops: n(e.troops) ?? 0,
    lost: n(e.lost) ?? 0,
    survivors: n(e.survivors) ?? 0,
    kills: n(e.kills),
    severe: n(e.severe),
    minor: n(e.minor),
    lostRange: n(l.median) != null ? { p10: n(l.p10) ?? 0, median: n(l.median)!, p90: n(l.p90) ?? 0 } : null,
    byType: TROOP_TYPES.flatMap((type) => {
      const t = obj(obj(e.by_type)[type]);
      return n(t.troops) ? [{ type, troops: n(t.troops)!, lost: n(t.lost) ?? 0, survivors: n(t.survivors) ?? 0, kills: n(t.kills) }] : [];
    }),
  };
}

export function readSimResult(raw: unknown): SimResult {
  const d = obj(raw);
  const w = obj(d.win_chance);
  const runs = obj(d.runs);
  const exp = obj(d.expected);
  const rounds = obj(runs.rounds);
  const winner = d.winner === "attacker" || d.winner === "defender" || d.winner === "draw" ? d.winner : null;
  return {
    winner,
    chance: { attacker: n(w.attacker) ?? 0, defender: n(w.defender) ?? 0, draw: n(w.draw) ?? 0 },
    runs: n(runs.count) ?? 0,
    rounds: { median: n(rounds.median) ?? n(exp.rounds), min: n(rounds.min), max: n(rounds.max) },
    attacker: readSide(exp.attacker, runs.attacker_lost),
    defender: readSide(exp.defender, runs.defender_lost),
    notes: arr(d.notes).flatMap((x) => (typeof x === "string" ? [x] : [])).slice(0, 8),
  };
}
