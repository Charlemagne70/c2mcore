import type { NextRequest } from "next/server";
import { hasPremiumAccess, premiumRequired } from "@/lib/auth/premium";
import { predictKvk } from "@/lib/kvk/predict";
import { getEloTable, getKingdomStrength } from "@/lib/queries";

/** Prédiction KvK détaillée : fonction Premium (session ou clé API). */
export async function GET(req: NextRequest) {
  if (!(await hasPremiumAccess(req))) return premiumRequired();
  const a = Number(req.nextUrl.searchParams.get("a"));
  const b = Number(req.nextUrl.searchParams.get("b"));
  const days = Math.min(60, Math.max(0, Number(req.nextUrl.searchParams.get("days")) || 0));
  if (!Number.isInteger(a) || !Number.isInteger(b) || a <= 0 || b <= 0) {
    return Response.json({ ok: false, error: "params a et b (n° de royaume) requis" }, { status: 400 });
  }
  const elo = await getEloTable();
  const [ka, kb] = await Promise.all([getKingdomStrength(a, elo), getKingdomStrength(b, elo)]);
  if (!ka || !kb) return Response.json({ ok: false, error: "royaume sans données" }, { status: 404 });
  return Response.json({ ok: true, a: ka, b: kb, prediction: predictKvk(ka, kb, { daysAhead: days }) });
}
