import { prisma } from "@/lib/db";
import { getJeabslist } from "@/lib/sync/client";

/**
 * Image d'une île (rendu de la source, WebP ~600 Ko). Servie seulement pour
 * une empreinte enregistrée ; nginx la met en cache (bloc /img/), le navigateur aussi.
 */
const cache = new Map<string, { body: ArrayBuffer; type: string }>();
const MAX_ENTRIES = 40;

const headersFor = (type: string) => ({
  "Content-Type": type,
  "Cache-Control": "public, max-age=2592000, immutable",
  "X-Content-Type-Options": "nosniff",
});

export async function GET(_req: Request, ctx: { params: Promise<{ id: string; hash: string }> }) {
  const { id, hash: raw } = await ctx.params;
  const hash = raw.replace(/\.(webp|png)$/, "");
  if (!/^\d{1,12}$/.test(id) || !/^[0-9a-f]{64}$/.test(hash)) return new Response("Not found", { status: 404 });

  const key = `${id}/${hash}`;
  const hit = cache.get(key);
  if (hit) return new Response(hit.body, { headers: headersFor(hit.type) });

  const known = await prisma.playerIsland.count({ where: { playerId: id, imageHash: hash } });
  const client = getJeabslist();
  if (!known || !client) return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=600" } });

  let img: Awaited<ReturnType<typeof client.islandImage>> = null;
  try {
    img = await client.islandImage(id, hash);
  } catch {
    return new Response("Bad gateway", { status: 502 });
  }
  if (!img || !img.type.startsWith("image/")) return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=600" } });
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  cache.set(key, img);
  return new Response(img.body, { headers: headersFor(img.type) });
}
