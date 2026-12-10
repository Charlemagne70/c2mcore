import { dynamicRequest, intParam, ok } from "@/lib/api";
import { getKingdomRanking } from "@/lib/queries";

/** Classement des royaumes (dernière photo connue de chacun). `?limit=` (500 max). */
export async function GET(req: Request) {
  await dynamicRequest();
  const limit = intParam(new URL(req.url), "limit", 100, 500);
  const rows = await getKingdomRanking();
  return ok({ total: rows.length, kingdoms: rows.slice(0, limit) });
}
