import { within } from "@/lib/sync/budget";
import { simCatalog } from "@/lib/sync/battle-sim";
import { uiRoute } from "@/lib/ui-api";

/** Héros et types de combat acceptés par le simulateur. */
export const GET = uiRoute(async () => {
  const catalog = await within(simCatalog(), 15_000, null);
  return catalog ? { ok: true, catalog } : { ok: false, error: "unavailable" };
});
