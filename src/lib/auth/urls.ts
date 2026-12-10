/** URL absolue du site (APP_URL), pour les redirections derrière le proxy. */
export function siteUrl(path: string, req?: Request) {
  const base = process.env.APP_URL || (req ? new URL(req.url).origin : "http://localhost:3000");
  return new URL(path, base);
}

/** Chemin de retour sûr : uniquement un chemin interne (« /… », pas « //… »). */
export function safeNext(v: string | null | undefined, fallback = "/account") {
  return v && /^\/(?!\/)[\w\-./?=&%]*$/.test(v) && v.length < 200 ? v : fallback;
}
