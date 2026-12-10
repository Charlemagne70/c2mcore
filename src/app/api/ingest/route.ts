import { hasBearer, unauthorized } from "@/lib/auth/token";
import { ingestPlayer } from "@/lib/ingest/ingest";
import { ingestBatch } from "@/lib/ingest/schema";

/** Import en masse (CSV converti, outils internes). Protégé par INGEST_TOKEN. */
export async function POST(req: Request) {
  if (!hasBearer(req, "INGEST_TOKEN")) return unauthorized();
  const parsed = ingestBatch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: parsed.error.issues.slice(0, 20) }, { status: 400 });
  let transfers = 0;
  let created = 0;
  for (const obs of parsed.data.players) {
    const r = await ingestPlayer(obs, parsed.data.source);
    if (r.transfer) transfers++;
    if (r.created) created++;
  }
  return Response.json({ ok: true, ingested: parsed.data.players.length, created, transfers });
}
