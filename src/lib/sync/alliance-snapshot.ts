import { prisma } from "@/lib/db";
import type { DataSource } from "@/generated/prisma/client";

const GAP_MS = 20 * 3600_000;

/**
 * Enregistre la puissance d'une alliance, sauf si un relevé de la même source,
 * avec la même puissance, existe déjà depuis moins de 20 h (synchro relancée…).
 */
export async function recordAllianceSnapshot(data: { allianceId: string; capturedAt: Date; power: bigint; memberCount: number; source: DataSource; kills?: bigint | null }) {
  const last = await prisma.allianceSnapshot.findFirst({
    where: { allianceId: data.allianceId, source: data.source, capturedAt: { gt: new Date(data.capturedAt.getTime() - GAP_MS) } },
    orderBy: { capturedAt: "desc" },
    select: { power: true, memberCount: true },
  });
  if (last && last.power === data.power && (data.memberCount === 0 || last.memberCount === data.memberCount)) return false;
  await prisma.allianceSnapshot.create({ data });
  return true;
}
