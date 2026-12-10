import { z } from "zod";
import { hasBearer, unauthorized } from "@/lib/auth/token";
import { prisma } from "@/lib/db";

const body = z.object({
  code: z.string().min(3).max(40),
  rewards: z.string().max(500).optional(),
  expiresAt: z.coerce.date().optional(),
  active: z.boolean().default(true),
});

export async function POST(req: Request) {
  if (!hasBearer(req, "ADMIN_TOKEN")) return unauthorized();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ ok: false, error: p.error.issues }, { status: 400 });
  const { code, ...rest } = p.data;
  const saved = await prisma.giftCode.upsert({ where: { code }, create: { code, ...rest }, update: rest });
  return Response.json({ ok: true, code: saved });
}
