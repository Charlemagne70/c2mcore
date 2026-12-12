import { prisma } from "@/lib/db";
import { ingestPlayer } from "@/lib/ingest/ingest";
import { playerObservation } from "@/lib/ingest/schema";
import { MightPulseError } from "@/lib/sources/mightpulse";
import { envelopeToObservation } from "@/lib/sources/mightpulse-map";
import { getMightPulse } from "@/lib/sync/client";
import { uiRoute } from "@/lib/ui-api";

// Une relecture au plus toutes les 2 min par joueur, quel que soit le nombre de visiteurs.
const MIN_INTERVAL_MS = 2 * 60_000;
const inflight = new Map<string, Promise<void>>();

const select = { kingdomId: true, x: true, y: true, coordsAt: true, shieldEndsAt: true, burnEndsAt: true } as const;

/** Position live d'un joueur : relue chez la source (1 appel), sinon la dernière connue. */
export const GET = uiRoute(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^\d{1,12}$/.test(id)) return { ok: false, error: "bad_request" };
  const before = await prisma.player.findUnique({ where: { id }, select });
  if (!before) return { ok: false, error: "not_found" };

  const client = getMightPulse();
  const recent = before.coordsAt && Date.now() - before.coordsAt.getTime() < MIN_INTERVAL_MS;
  const lowBudget = (client?.lastRate?.remainingDay ?? Infinity) <= 200;
  let live = false;
  if (client && !recent && !lowBudget) {
    let job = inflight.get(id);
    if (!job) {
      job = (async () => {
        try {
          const { data, status } = await client.player(id, { include: "base", wait: 8, maxAge: 120 });
          if (status !== 202 && data.player) await ingestPlayer(playerObservation.parse(envelopeToObservation(data)), "MIGHTPULSE");
        } catch (e) {
          if (!(e instanceof MightPulseError)) console.error("[locate]", id, e);
        }
      })().finally(() => inflight.delete(id));
      inflight.set(id, job);
    }
    await job;
    live = true;
  }
  const p = await prisma.player.findUnique({ where: { id }, select });
  return { ok: true, live: live && !!p?.coordsAt && p.coordsAt > (before.coordsAt ?? new Date(0)), position: p };
});
