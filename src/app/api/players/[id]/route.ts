import { toJSONSafe } from "@/lib/format";
import { getPlayerFull } from "@/lib/queries";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const p = await getPlayerFull(id);
  if (!p) return Response.json({ ok: false, error: "not_found" }, { status: 404 });
  const { snapshots, ...player } = p;
  return Response.json(
    toJSONSafe({
      ok: true,
      player,
      history: snapshots.map((s) => ({ at: s.capturedAt, power: s.power, kills: s.kills, kingdom: s.kingdomId })),
    }),
  );
}
