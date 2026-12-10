/** Clés API personnelles (Premium) : « c2m_<43 caractères> », seule l'empreinte est stockée. */
import { prisma } from "@/lib/db";
import { randomToken, sha256 } from "./crypto";
import { effectiveTier } from "./session";

export const MAX_KEYS_PER_USER = 5;
const KEY_RE = /^c2m_[A-Za-z0-9_-]{43}$/;

export async function createApiKey(userId: string, name: string) {
  const active = await prisma.apiKey.count({ where: { userId, revokedAt: null } });
  if (active >= MAX_KEYS_PER_USER) throw new Error(`${MAX_KEYS_PER_USER} clés actives maximum`);
  const key = `c2m_${randomToken()}`;
  await prisma.apiKey.create({
    data: { userId, name: name.trim().slice(0, 40) || "Ma clé", prefix: key.slice(0, 10), hash: sha256(key) },
  });
  return key; // affichée une seule fois
}

export async function revokeApiKey(userId: string, id: string) {
  await prisma.apiKey.updateMany({ where: { id, userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

/** Clé lue dans `Authorization: Bearer`, `X-API-Key` ou `?key=`. */
export function readApiKey(req: Request): string | null {
  const auth = req.headers.get("authorization")?.match(/^Bearer\s+(c2m_\S+)$/i)?.[1];
  const key = auth ?? req.headers.get("x-api-key") ?? new URL(req.url).searchParams.get("key");
  return key && KEY_RE.test(key) ? key : null;
}

/** Clé valide et non révoquée -> sa ligne, l'utilisateur et son niveau réel. */
export async function resolveApiKey(key: string) {
  const row = await prisma.apiKey.findUnique({ where: { hash: sha256(key) }, include: { user: true } });
  if (!row || row.revokedAt) return null;
  // Mise à jour de « dernière utilisation » au plus une fois par minute.
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    await prisma.apiKey.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } });
  }
  return { key: row, user: row.user, tier: effectiveTier(row.user) };
}
