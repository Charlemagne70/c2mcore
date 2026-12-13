import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { parseSkins, parseTroops } from "@/lib/looks";

/**
 * Enregistre les niveaux des troupes et les apparences d'une réponse de la
 * source. Une liste vide ne remplace pas une liste connue (la source peut ne
 * rien renvoyer faute de rapport de combat récent). Renvoie true si le joueur existe.
 */
export async function saveLooks(playerId: string, raw: { troops?: unknown; skins?: unknown }, at = new Date()) {
  const troops = parseTroops(raw.troops);
  const skins = parseSkins(raw.skins);
  // Rien de connu : on note quand même la lecture, pour ne pas relire en boucle.
  const res = await prisma.player.updateMany({
    where: { id: playerId },
    data: {
      ...(troops.length ? { troops: troops as unknown as Prisma.InputJsonValue } : {}),
      ...(skins.length ? { skins: skins as unknown as Prisma.InputJsonValue } : {}),
      looksAt: at,
    },
  });
  return res.count > 0;
}
