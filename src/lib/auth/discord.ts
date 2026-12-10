/** Connexion « Se connecter avec Discord » (OAuth2, scope identify uniquement). */

export interface DiscordConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function discordConfig(): DiscordConfig | null {
  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  const appUrl = process.env.APP_URL;
  if (!clientId || !clientSecret || !appUrl) return null;
  return { clientId, clientSecret, redirectUri: `${appUrl.replace(/\/$/, "")}/auth/discord/callback` };
}

export function authorizeUrl(cfg: DiscordConfig, state: string) {
  const u = new URL("https://discord.com/oauth2/authorize");
  u.search = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: "code",
    scope: "identify",
    state,
    prompt: "none",
  }).toString();
  return u.toString();
}

export interface DiscordUser {
  id: string;
  username: string;
  global_name?: string | null;
  avatar?: string | null;
}

/** Échange le code contre un jeton, puis lit le profil Discord. */
export async function fetchDiscordUser(cfg: DiscordConfig, code: string): Promise<DiscordUser> {
  const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      grant_type: "authorization_code",
      code,
      redirect_uri: cfg.redirectUri,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!tokenRes.ok) throw new Error(`Discord token HTTP ${tokenRes.status}`);
  const { access_token } = (await tokenRes.json()) as { access_token?: string };
  if (!access_token) throw new Error("Discord : pas de jeton d'accès");

  const meRes = await fetch("https://discord.com/api/users/@me", {
    headers: { authorization: `Bearer ${access_token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!meRes.ok) throw new Error(`Discord profil HTTP ${meRes.status}`);
  const me = (await meRes.json()) as DiscordUser;
  if (!/^\d{5,25}$/.test(me.id ?? "")) throw new Error("Discord : identifiant invalide");
  return me;
}

export function discordAvatarUrl(u: DiscordUser): string | null {
  if (!u.avatar || !/^(a_)?[0-9a-f]{32}$/.test(u.avatar)) return null;
  return `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=128`;
}
