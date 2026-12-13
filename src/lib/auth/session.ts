/**
 * Sessions de connexion : cookie httpOnly portant un jeton aléatoire ; la
 * base ne garde que son empreinte SHA-256 (une fuite de la base ne permet pas
 * d'usurper une session).
 */
import { cookies } from "next/headers";
import { cache } from "react";
import { prisma } from "@/lib/db";
import type { Tier, User } from "@/generated/prisma/client";
import { randomToken, sha256 } from "./crypto";

export const SESSION_COOKIE = "c2m_session";
const SESSION_DAYS = 30;

export type CurrentUser = User & { effectiveTier: Tier };

/** Niveau réel : un Premium échu redevient Gratuit. */
export function effectiveTier(u: Pick<User, "tier" | "premiumUntil">, now = new Date()): Tier {
  if (u.tier === "PREMIUM" && (!u.premiumUntil || u.premiumUntil > now)) return "PREMIUM";
  return "FREE";
}

export const isPremium = (u: CurrentUser | null | undefined) => u?.effectiveTier === "PREMIUM";

/**
 * Outils KvK Premium (simulateur, prévisions, préparation) : ouverts à tous
 * pour l'instant. Passer à false pour les réserver aux membres Premium.
 */
export const KVK_TOOLS_OPEN = true;
export const hasKvkTools = (u: CurrentUser | null | undefined) => KVK_TOOLS_OPEN || isPremium(u);
/** Bouton « Mettre à jour » d'une fiche joueur : ouvert à tous pour l'instant, Premium ensuite (passer à false). */
export const MANUAL_REFRESH_OPEN = true;
export const canRefreshPlayer = (u: CurrentUser | null | undefined) => MANUAL_REFRESH_OPEN || isPremium(u);

export function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: (process.env.APP_URL ?? "").startsWith("https://"),
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export async function createSession(userId: string) {
  const token = randomToken();
  await prisma.session.create({
    data: { id: sha256(token), userId, expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000) },
  });
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(SESSION_DAYS * 86_400));
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { id: sha256(token) } });
  store.set(SESSION_COOKIE, "", cookieOptions(0));
}

/** Utilisateur connecté (une seule lecture en base par requête). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const session = await prisma.session.findUnique({ where: { id: sha256(token) }, include: { user: true } });
  if (!session || session.expiresAt < new Date()) return null;
  return { ...session.user, effectiveTier: effectiveTier(session.user) };
});
