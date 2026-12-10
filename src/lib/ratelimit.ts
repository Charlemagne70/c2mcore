/**
 * Limitation de l'API publique par appelant :
 *   - sans clé : par adresse IP (en-tête X-Real-IP posé par Nginx) ;
 *   - clé Premium : quotas plus élevés.
 * Fenêtre glissante d'une minute en mémoire (un seul process web) et compteur
 * du jour en base (ApiCallCount), partagé et persistant.
 */
import { prisma } from "@/lib/db";
import { readApiKey, resolveApiKey } from "@/lib/auth/apikey";
import type { Tier } from "@/generated/prisma/client";

export const API_LIMITS = {
  anonymous: { perMinute: Number(process.env.API_ANON_PER_MIN) || 30, perDay: Number(process.env.API_ANON_PER_DAY) || 1000 },
  PREMIUM: { perMinute: Number(process.env.API_PREMIUM_PER_MIN) || 300, perDay: Number(process.env.API_PREMIUM_PER_DAY) || 50000 },
} as const;

const windows = new Map<string, number[]>();
let lastSweep = Date.now();

/** Vrai si l'appel passe dans la fenêtre d'une minute. */
export function hitMinute(caller: string, limit: number, now = Date.now()): boolean {
  if (now - lastSweep > 5 * 60_000) {
    for (const [k, v] of windows) if (!v.length || now - v[v.length - 1] > 60_000) windows.delete(k);
    lastSweep = now;
  }
  const w = (windows.get(caller) ?? []).filter((t) => now - t < 60_000);
  if (w.length >= limit) {
    windows.set(caller, w);
    return false;
  }
  w.push(now);
  windows.set(caller, w);
  return true;
}

/** Incrémente le compteur du jour ; renvoie le total, ou null si la limite est atteinte. */
async function hitDay(caller: string, limit: number): Promise<number | null> {
  const day = new Date().toISOString().slice(0, 10);
  const rows = await prisma.$queryRaw<{ calls: number }[]>`
    INSERT INTO "ApiCallCount" ("caller", "day", "calls") VALUES (${caller}, ${day}, 1)
    ON CONFLICT ("caller", "day") DO UPDATE SET "calls" = "ApiCallCount"."calls" + 1
    WHERE "ApiCallCount"."calls" < ${limit}
    RETURNING "calls"`;
  return rows[0]?.calls ?? null;
}

export function clientIp(req: Request): string {
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  return ip.trim().slice(0, 64);
}

export type GuardResult =
  | { ok: true; tier: Tier | "anonymous"; userId: string | null; headers: Record<string, string> }
  | { ok: false; response: Response };

const deny = (status: number, error: string, message: string, headers: Record<string, string> = {}) =>
  ({ ok: false as const, response: Response.json({ ok: false, error, message }, { status, headers: { "access-control-allow-origin": "*", ...headers } }) });

/**
 * Contrôle d'accès d'une route de l'API publique.
 * `premium` : réservée aux clés Premium (outils avancés).
 */
export async function guardApi(req: Request, opts: { premium?: boolean } = {}): Promise<GuardResult> {
  const rawKey = readApiKey(req);
  let caller: string;
  let tier: Tier | "anonymous" = "anonymous";
  let userId: string | null = null;

  if (rawKey) {
    const resolved = await resolveApiKey(rawKey);
    if (!resolved) return deny(401, "invalid_key", "Clé API inconnue ou révoquée.");
    if (resolved.tier !== "PREMIUM") return deny(403, "premium_required", "Les clés API sont réservées aux comptes Premium.");
    caller = `key:${resolved.key.id}`;
    tier = "PREMIUM";
    userId = resolved.user.id;
  } else {
    if (opts.premium) return deny(403, "premium_required", "Fonction Premium : ajoute ta clé API (Authorization: Bearer c2m_…).");
    caller = `ip:${clientIp(req)}`;
  }

  const limits = tier === "PREMIUM" ? API_LIMITS.PREMIUM : API_LIMITS.anonymous;
  if (!hitMinute(caller, limits.perMinute)) {
    return deny(429, "rate_limited", `Limite de ${limits.perMinute} requêtes par minute atteinte.`, { "retry-after": "60" });
  }
  const used = await hitDay(caller, limits.perDay);
  if (used == null) {
    return deny(429, "daily_limit", `Limite de ${limits.perDay} requêtes par jour atteinte${tier === "anonymous" ? " : passe Premium pour une clé API" : ""}.`);
  }
  return {
    ok: true,
    tier,
    userId,
    headers: {
      "x-ratelimit-limit-day": String(limits.perDay),
      "x-ratelimit-remaining-day": String(Math.max(0, limits.perDay - used)),
      "x-ratelimit-limit-minute": String(limits.perMinute),
    },
  };
}
