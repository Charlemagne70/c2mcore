import { hasPremiumAccess, premiumRequired } from "@/lib/auth/premium";
import { prisma } from "@/lib/db";

function csvCell(v: unknown) {
  const s = v == null ? "" : String(v);
  // Neutralise les formules (injection CSV dans Excel / Sheets).
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Export CSV du roster : fonction Premium. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await hasPremiumAccess(req))) return premiumRequired();
  const { id } = await ctx.params;
  const a = await prisma.alliance.findUnique({
    where: { id },
    include: { members: { orderBy: { power: { sort: "desc", nulls: "last" } } } },
  });
  if (!a) return new Response("Alliance introuvable", { status: 404 });

  const header = ["governor_id", "pseudo", "royaume", "chateau", "puissance", "kills", "vu_le"];
  const lines = a.members.map((m) =>
    [m.id, m.nickname, m.kingdomId, m.castleLevel, m.power, m.kills, m.lastSeenAt.toISOString()].map(csvCell).join(","),
  );
  const body = "﻿" + [header.join(","), ...lines].join("\n");
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="roster-${a.kingdomId}-${a.tag.replace(/[^\w-]/g, "")}.csv"`,
    },
  });
}
