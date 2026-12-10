import { hasBearer, unauthorized } from "@/lib/auth/token";
import { setTierInput, setUserTier } from "@/lib/auth/admin";

/**
 * Activer / retirer le Premium : POST {"user":"<discordId|pseudo>","tier":"PREMIUM","days":30}
 * avec Authorization: Bearer $ADMIN_TOKEN.
 */
export async function POST(req: Request) {
  if (!hasBearer(req, "ADMIN_TOKEN")) return unauthorized();
  const parsed = setTierInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "bad_request", issues: parsed.error.issues }, { status: 400 });
  const user = await setUserTier(parsed.data);
  if (!user) return Response.json({ ok: false, error: "not_found" }, { status: 404 });
  return Response.json({ ok: true, user: { id: user.id, discordId: user.discordId, username: user.username, tier: user.tier, premiumUntil: user.premiumUntil } });
}
