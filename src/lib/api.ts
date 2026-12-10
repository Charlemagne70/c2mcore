/**
 * Réponses de l'API publique C2MCore (/api/v1) : JSON, BigInt en chaînes,
 * lecture seule, ouverte aux autres sites (CORS) et limitée par appelant.
 */
import { connection } from "next/server";
import { toJSONSafe } from "@/lib/format";
import { guardApi } from "@/lib/ratelimit";

const BASE_HEADERS = {
  "access-control-allow-origin": "*",
  "cache-control": "private, max-age=60",
};

export function ok(data: Record<string, unknown>, status = 200) {
  return Response.json(toJSONSafe({ ok: true, ...data }), { status, headers: BASE_HEADERS });
}

export function fail(error: string, status: number, message?: string) {
  return Response.json({ ok: false, error, ...(message ? { message } : {}) }, { status, headers: BASE_HEADERS });
}

/** Toujours exécuté à la requête (pas de prérendu au build). */
export const dynamicRequest = connection;

/** Entier positif borné lu dans la query string, sinon la valeur par défaut. */
export function intParam(url: URL, name: string, fallback: number, max: number) {
  const n = Number(url.searchParams.get(name));
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback;
}

/**
 * Enveloppe une route : contrôle d'accès et quotas, puis ajoute les en-têtes
 * de quota à la réponse. `premium` réserve la route aux clés Premium.
 */
export function apiRoute<C>(handler: (req: Request, ctx: C) => Promise<Response>, opts: { premium?: boolean } = {}) {
  return async (req: Request, ctx: C) => {
    await connection();
    const g = await guardApi(req, opts);
    if (!g.ok) return g.response;
    const res = await handler(req, ctx);
    for (const [k, v] of Object.entries(g.headers)) res.headers.set(k, v);
    return res;
  };
}
