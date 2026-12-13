/**
 * Routes internes du site (/api/ui/*), appelées par les composants
 * interactifs : pas de quota journalier, seulement une limite par minute et
 * par IP pour empêcher l'aspiration.
 */
import { connection } from "next/server";
import { brand } from "@/lib/api";
import { toJSONSafe } from "@/lib/format";
import { clientIp, hitMinute } from "@/lib/ratelimit";

const PER_MINUTE = Number(process.env.UI_PER_MIN) || 120;

export function uiRoute<C>(handler: (req: Request, ctx: C) => Promise<unknown>) {
  return async (req: Request, ctx: C) => {
    await connection();
    if (!hitMinute(`ui:${clientIp(req)}`, PER_MINUTE)) {
      return Response.json({ ok: false, error: "rate_limited" }, { status: 429, headers: { "retry-after": "30" } });
    }
    const data = await handler(req, ctx);
    return Response.json(brand(toJSONSafe(data)), { headers: { "cache-control": "private, max-age=15" } });
  };
}
