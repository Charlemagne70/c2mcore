/**
 * Réponses de l'API publique C2MCore (/api/v1) : JSON, BigInt en chaînes,
 * lecture seule et ouverte aux autres sites (CORS).
 */
import { connection } from "next/server";
import { toJSONSafe } from "@/lib/format";

const HEADERS = {
  "access-control-allow-origin": "*",
  "cache-control": "public, max-age=60",
};

export function ok(data: Record<string, unknown>, status = 200) {
  return Response.json(toJSONSafe({ ok: true, ...data }), { status, headers: HEADERS });
}

export function fail(error: string, status: number, message?: string) {
  return Response.json({ ok: false, error, ...(message ? { message } : {}) }, { status, headers: HEADERS });
}

/** Toujours exécuté à la requête (pas de prérendu au build). */
export const dynamicRequest = connection;

/** Entier positif borné lu dans la query string, sinon la valeur par défaut. */
export function intParam(url: URL, name: string, fallback: number, max: number) {
  const n = Number(url.searchParams.get(name));
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback;
}
