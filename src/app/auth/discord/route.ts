import { cookies } from "next/headers";
import { randomToken } from "@/lib/auth/crypto";
import { authorizeUrl, discordConfig } from "@/lib/auth/discord";
import { cookieOptions } from "@/lib/auth/session";
import { safeNext, siteUrl } from "@/lib/auth/urls";

/** Démarre la connexion Discord (jeton anti-CSRF « state » en cookie, 10 min). */
export async function GET(req: Request) {
  const cfg = discordConfig();
  if (!cfg) return Response.redirect(siteUrl("/account?error=disabled", req), 303);
  const state = randomToken(16);
  const next = safeNext(new URL(req.url).searchParams.get("next"));
  (await cookies()).set("c2m_oauth", `${state}|${next}`, cookieOptions(600));
  return Response.redirect(authorizeUrl(cfg, state), 303);
}
