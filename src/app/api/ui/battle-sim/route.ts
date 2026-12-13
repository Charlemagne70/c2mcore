import { simInput } from "@/lib/battle-sim";
import { clientIp, hitMinute } from "@/lib/ratelimit";
import { within } from "@/lib/sync/budget";
import { runSimulation, type SimOutcome } from "@/lib/sync/battle-sim";
import { uiRoute } from "@/lib/ui-api";

/** Simulations par visiteur et par minute (la source a sa propre limite, partagée par tout le site). */
const SIM_PER_MINUTE = 6;

/** Simule un combat entre deux armées (100 combats). */
export const POST = uiRoute(async (req: Request) => {
  if (!hitMinute(`sim:${clientIp(req)}`, SIM_PER_MINUTE)) return { ok: false, error: "rate_limited" };
  const body = simInput.safeParse(await req.json().catch(() => null));
  if (!body.success) return { ok: false, error: "invalid", message: "Saisie invalide." };
  return within(runSimulation(body.data), 30_000, { ok: false, error: "unavailable" } as SimOutcome);
});
