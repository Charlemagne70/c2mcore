import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { discordAvatarUrl, discordConfig, fetchDiscordUser } from "@/lib/auth/discord";
import { cookieOptions, createSession } from "@/lib/auth/session";
import { safeNext, siteUrl } from "@/lib/auth/urls";

const sameString = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Retour de Discord : vérifie « state », crée ou met à jour le compte, ouvre la session. */
export async function GET(req: Request) {
  const cfg = discordConfig();
  const url = new URL(req.url);
  const store = await cookies();
  const [expected = "", next = "/account"] = (store.get("c2m_oauth")?.value ?? "").split("|");
  store.set("c2m_oauth", "", cookieOptions(0));

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  if (!cfg || !code || !expected || !sameString(state, expected)) {
    return Response.redirect(siteUrl("/account?error=login", req), 303);
  }

  try {
    const d = await fetchDiscordUser(cfg, code);
    const admins = (process.env.ADMIN_DISCORD_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const profile = { username: (d.global_name || d.username).slice(0, 64), avatarUrl: discordAvatarUrl(d), lastLoginAt: new Date() };
    const user = await prisma.user.upsert({
      where: { discordId: d.id },
      create: { discordId: d.id, ...profile, isAdmin: admins.includes(d.id) },
      update: { ...profile, ...(admins.includes(d.id) ? { isAdmin: true } : {}) },
    });
    await createSession(user.id);
    return Response.redirect(siteUrl(safeNext(next), req), 303);
  } catch (e) {
    console.error("[auth] Discord", e);
    return Response.redirect(siteUrl("/account?error=discord", req), 303);
  }
}
