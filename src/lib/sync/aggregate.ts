import { prisma } from "@/lib/db";
import type { DataSource } from "@/generated/prisma/client";

/**
 * Photographie quotidienne des alliances à partir de leurs membres connus.
 * (La puissance d'un royaume vient directement de MightPulse, plus complète.)
 */
export async function snapshotAlliances(source: DataSource) {
  const rows = await prisma.$queryRaw<{ allianceId: string; power: bigint; kills: bigint; members: bigint }[]>`
    SELECT "allianceId", COALESCE(SUM(power), 0)::bigint AS power, COALESCE(SUM(kills), 0)::bigint AS kills, COUNT(*)::bigint AS members
    FROM "Player" WHERE "allianceId" IS NOT NULL GROUP BY "allianceId"`;
  if (rows.length === 0) return 0;
  await prisma.allianceSnapshot.createMany({
    data: rows.map((r) => ({
      allianceId: r.allianceId,
      power: r.power,
      kills: r.kills,
      memberCount: Number(r.members),
      source,
    })),
  });
  return rows.length;
}
