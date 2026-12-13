import { msg } from "@/i18n/translate";
import { memo } from "@/lib/cache";
import { buildSimRequest, readCatalog, readSimResult, type SimCatalog, type SimInput, type SimResult } from "@/lib/battle-sim";
import { JeabslistError } from "@/lib/sources/jeabslist";
import { getJeabslist } from "./client";

/** Catalogue du simulateur (héros, types de combat) : change rarement, gardé 24 h. */
export async function simCatalog(): Promise<SimCatalog | null> {
  const jl = getJeabslist();
  if (!jl) return null;
  try {
    return await memo("jl:sim:catalog", 24 * 3600_000, async () => readCatalog(await jl.call<unknown>("battle_sim_catalog", {}, "on-demand")));
  } catch (e) {
    console.warn("[sim] catalogue", e instanceof Error ? e.message : e);
    return null;
  }
}

export type SimOutcome = { ok: true; result: SimResult } | { ok: false; error: "unavailable" | "invalid" | "busy"; message?: string };

/** Lance une simulation (100 combats). */
export async function runSimulation(input: SimInput): Promise<SimOutcome> {
  const jl = getJeabslist();
  const catalog = await simCatalog();
  if (!jl || !catalog) return { ok: false, error: "unavailable" };
  const battle = catalog.battles.find((b) => b.key === input.battle);
  if (!battle) return { ok: false, error: "invalid", message: msg("Type de combat inconnu.") };
  const known = new Set(catalog.heroes.map((h) => h.name));
  const unknown = [...input.attacker.heroes, ...input.defender.heroes].find((h) => !known.has(h));
  if (unknown) return { ok: false, error: "invalid", message: `Héros inconnu : ${unknown}.` };
  const req = buildSimRequest(input, battle.rally);
  if (!req.attacker.troops.length || !req.defender.troops.length) return { ok: false, error: "invalid", message: msg("Il faut des troupes des deux côtés.") };
  try {
    return { ok: true, result: readSimResult(await jl.call<unknown>("battle_sim_simulate", { request: req }, "on-demand")) };
  } catch (e) {
    if (e instanceof JeabslistError) {
      if (e.code === "quota" || e.code === "rate") return { ok: false, error: "busy" };
      if (/invalid_request|HTTP 400/.test(e.message)) return { ok: false, error: "invalid", message: e.message.replace(/^.*?"message":"([^"]+)".*$/, "$1") };
      console.warn("[sim]", e.code, e.message);
      return { ok: false, error: "unavailable" };
    }
    console.error("[sim]", e);
    return { ok: false, error: "unavailable" };
  }
}
