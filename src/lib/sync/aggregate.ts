import { prisma } from "@/lib/db";
import type { DataSource } from "@/generated/prisma/client";

/**
 * Photographie quotidienne des alliances à partir de leurs membres connus.
 * (La puissance d'un royaume vient directement de MightPulse, plus complète ;
 * celle d'une alliance de Jeabslist quand il l'a fournie récemment.)
 */
export async function snapshotAlliances(source: DataSource) {
  const rows = await prisma.$queryRaw<{ allianceId: string; power: bigint; kills: bigint; members: bigint }[]>`
    SELECT "allianceId", COALESCE(SUM(power), 0)::bigint AS power, COALESCE(SUM(kills), 0)::bigint AS kills, COUNT(*)::bigint AS members
    FROM "Player" p WHERE "allianceId" IS NOT NULL
      -- Une puissance officielle récente (classement MightPulse ou Jeabslist) prime
      -- sur la somme des membres connus. On reconnaît ces relevés officiels à
      -- leurs kills absents : les sommes de membres, elles, en ont toujours.
      AND NOT EXISTS (
        SELECT 1 FROM "AllianceSnapshot" s
        WHERE s."allianceId" = p."allianceId" AND s.kills IS NULL AND s."capturedAt" > now() - interval '48 hours'
      )
      -- Une somme de membres déjà relevée dans les 20 dernières heures suffit.
      AND NOT EXISTS (
        SELECT 1 FROM "AllianceSnapshot" s
        WHERE s."allianceId" = p."allianceId" AND s.kills IS NOT NULL AND s.source = ${source}::"DataSource" AND s."capturedAt" > now() - interval '20 hours'
      )
    GROUP BY "allianceId"`;
  // Relevés officiels sans effectif (classement MightPulse) : on y reporte le nombre de membres connus.
  await prisma.$executeRaw`
    UPDATE "AllianceSnapshot" s SET "memberCount" = m.members
    FROM (SELECT "allianceId", COUNT(*)::int AS members FROM "Player" WHERE "allianceId" IS NOT NULL GROUP BY "allianceId") m
    WHERE s."allianceId" = m."allianceId" AND s."memberCount" = 0 AND s.kills IS NULL AND s."capturedAt" > now() - interval '48 hours'`;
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
