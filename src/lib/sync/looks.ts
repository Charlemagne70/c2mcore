import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { parseSkins, parseTroops } from "@/lib/looks";
import { readBattleRecord } from "@/lib/player-events";

/**
 * Enregistre les niveaux des troupes et les apparences d'une réponse de la
 * source. Une liste vide ne remplace pas une liste connue (la source peut ne
 * rien renvoyer faute de rapport de combat récent). Renvoie true si le joueur existe.
 */
export async function saveLooks(playerId: string, raw: { troops?: unknown; skins?: unknown; battle?: unknown }, at = new Date()) {
  const troops = parseTroops(raw.troops);
  const skins = parseSkins(raw.skins);
  const battle = readBattleRecord(raw.battle);
  // Rien de connu : on note quand même la lecture, pour ne pas relire en boucle.
  const res = await prisma.player.updateMany({
    where: { id: playerId },
    data: {
      ...(troops.length ? { troops: troops as unknown as Prisma.InputJsonValue } : {}),
      ...(skins.length ? { skins: skins as unknown as Prisma.InputJsonValue } : {}),
      ...(battle ? { battleRecord: battle } : {}),
      looksAt: at,
    },
  });
  return res.count > 0;
}
