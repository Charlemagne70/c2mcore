import { memo } from "@/lib/cache";
import { readKingdomEvents, readTyrantGroup, readTyrantKingdom, readTyrantOverview, readWarPrep } from "@/lib/kingdom-live";
import { JeabslistError } from "@/lib/sources/jeabslist";
import { getJeabslist } from "./client";

const MIN = 60_000;

/** Appel mis en cache ; null si la source est absente, en panne ou ne connaît pas l'objet. */
async function cached<T>(key: string, ttl: number, tool: string, args: Record<string, unknown>, read: (raw: unknown) => T): Promise<T | null> {
  const jl = getJeabslist();
  if (!jl) return null;
  try {
    return await memo(key, ttl, async () => read(await jl.call<unknown>(tool, args, "on-demand")));
  } catch (e) {
    if (!(e instanceof JeabslistError)) console.error(`[${tool}]`, args, e);
    else if (e.code !== "not_found") console.warn(`[${tool}]`, args, e.code, e.message);
    return null;
  }
}

/** Événements spéciaux en cours et récents du royaume (classements) : 10 min. */
export const kingdomEvents = (kid: number) => cached(`jl:kevents:${kid}`, 10 * MIN, "get_kingdom_events", { kid }, (r) => readKingdomEvents(r));

/** Course de préparation KvK du royaume : 10 min pendant la préparation, sinon 1 h (selon la réponse). */
export const kingdomWarPrep = (kid: number) => cached(`jl:kprep:${kid}`, 15 * MIN, "get_kingdom_war_prep", { kid }, (r) => readWarPrep(r));

/** Division Flamedragon Tyrant du royaume : 1 h. */
export const tyrantOfKingdom = (kid: number) => cached(`jl:tyrant:k:${kid}`, 60 * MIN, "get_tyrant", { kid }, readTyrantKingdom);

/** Vue d'ensemble Flamedragon Tyrant (toutes les divisions) : 30 min. */
export const tyrantOverview = () => cached("jl:tyrant:all", 30 * MIN, "get_tyrant", {}, readTyrantOverview);

/** Une division Tyrant (Hall des Tyrans, royaumes membres) : 1 h. */
export const tyrantGroup = (groupId: number) => cached(`jl:tyrant:g:${groupId}`, 60 * MIN, "get_tyrant", { group_id: groupId }, readTyrantGroup);
