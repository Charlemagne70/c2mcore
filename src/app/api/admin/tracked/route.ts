import { z } from "zod";
import { hasBearer, unauthorized } from "@/lib/auth/token";
import { prisma } from "@/lib/db";

const body = z.object({ kingdomId: z.number().int().positive(), allianceTag: z.string().min(1).max(8).nullable().optional() });

/** Alliances / royaumes suivis en priorité par la synchro quotidienne. */
export async function GET(req: Request) {
  if (!hasBearer(req, "ADMIN_TOKEN")) return unauthorized();
  return Response.json({ ok: true, targets: await prisma.trackedTarget.findMany({ orderBy: { createdAt: "asc" } }) });
}

export async function POST(req: Request) {
  if (!hasBearer(req, "ADMIN_TOKEN")) return unauthorized();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ ok: false, error: p.error.issues }, { status: 400 });
  const allianceTag = p.data.allianceTag ?? null;
  const existing = await prisma.trackedTarget.findFirst({ where: { kingdomId: p.data.kingdomId, allianceTag } });
  const target = existing ?? (await prisma.trackedTarget.create({ data: { kingdomId: p.data.kingdomId, allianceTag } }));
  return Response.json({ ok: true, target });
}

export async function DELETE(req: Request) {
  if (!hasBearer(req, "ADMIN_TOKEN")) return unauthorized();
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return Response.json({ ok: false, error: "id requis" }, { status: 400 });
  await prisma.trackedTarget.delete({ where: { id } }).catch(() => null);
  return Response.json({ ok: true });
}
