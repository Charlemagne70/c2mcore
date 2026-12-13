import { proxiedSource } from "@/lib/img";

/** Cache mémoire des icônes (petites, en nombre limité) : évite de recontacter le CDN. */
const cache = new Map<string, { body: ArrayBuffer; type: string }>();
const MAX_ENTRIES = 3000;
const MAX_BYTES = 512 * 1024;

const headersFor = (type: string) => ({
  "Content-Type": type,
  "Cache-Control": "public, max-age=2592000, immutable",
  "X-Content-Type-Options": "nosniff",
});

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const path = (await ctx.params).path.join("/");
  const source = proxiedSource(path);
  if (!source) return new Response("Not found", { status: 404 });

  const hit = cache.get(path);
  if (hit) return new Response(hit.body, { headers: headersFor(hit.type) });

  let res: Response;
  try {
    res = await fetch(source, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; c2mcore-img/1.0)", Accept: "image/*" },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return new Response("Bad gateway", { status: 502 });
  }
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.startsWith("image/")) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=3600" } });
  }
  const body = await res.arrayBuffer();
  if (body.byteLength <= MAX_BYTES) {
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
    cache.set(path, { body, type });
  }
  return new Response(body, { headers: headersFor(type) });
}
