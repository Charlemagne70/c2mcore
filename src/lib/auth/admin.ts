import { z } from "zod";
import { prisma } from "@/lib/db";

export const setTierInput = z.object({
  /** ID interne, identifiant Discord ou pseudo exact. */
  user: z.string().min(1).max(64),
  tier: z.enum(["FREE", "PREMIUM"]),
  /** Durée du Premium en jours ; absent ou 0 = sans échéance. */
  days: z.coerce.number().int().min(0).max(3650).optional(),
});

/** Change le niveau d'un utilisateur. Renvoie l'utilisateur mis à jour, ou null s'il est introuvable. */
export async function setUserTier(input: z.infer<typeof setTierInput>) {
  const u = await prisma.user.findFirst({
    where: { OR: [{ id: input.user }, { discordId: input.user }, { username: { equals: input.user, mode: "insensitive" } }] },
  });
  if (!u) return null;
  const premiumUntil = input.tier === "PREMIUM" && input.days ? new Date(Date.now() + input.days * 86_400_000) : null;
  return prisma.user.update({ where: { id: u.id }, data: { tier: input.tier, premiumUntil } });
}
