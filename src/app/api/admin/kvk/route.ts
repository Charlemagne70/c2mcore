import { z } from "zod";
import { hasBearer, unauthorized } from "@/lib/auth/token";
import { prisma } from "@/lib/db";

/**
 * Saisie du vainqueur final d'un KvK (la bataille du château n'est pas
 * exposée par l'API) : c'est ce résultat qui alimente l'Elo et la mesure de
 * précision du modèle.
 */
const body = z.object({ season: z.number().int().positive(), kingdomA: z.number().int(), kingdomB: z.number().int(), winner: z.number().int() });

export async function POST(req: Request) {
  if (!hasBearer(req, "ADMIN_TOKEN")) return unauthorized();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ ok: false, error: p.error.issues }, { status: 400 });
  const { season, kingdomA, kingdomB, winner } = p.data;
  if (winner !== kingdomA && winner !== kingdomB) return Response.json({ ok: false, error: "winner doit être kingdomA ou kingdomB" }, { status: 400 });

  const s = await prisma.kvkSeason.upsert({ where: { number: season }, create: { number: season, startsAt: new Date() }, update: {} });
  for (const id of [kingdomA, kingdomB]) await prisma.kingdom.upsert({ where: { id }, create: { id }, update: {} });
  const match = await prisma.kvkMatch.findFirst({
    where: { seasonId: s.id, OR: [{ kingdomAId: kingdomA, kingdomBId: kingdomB }, { kingdomAId: kingdomB, kingdomBId: kingdomA }] },
  });
  const saved = match
    ? await prisma.kvkMatch.update({ where: { id: match.id }, data: { winnerKingdomId: winner } })
    : await prisma.kvkMatch.create({ data: { seasonId: s.id, kingdomAId: kingdomA, kingdomBId: kingdomB, winnerKingdomId: winner } });
  return Response.json({ ok: true, match: { id: saved.id, winner: saved.winnerKingdomId } });
}
