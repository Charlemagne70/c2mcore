import { readApiKey, resolveApiKey } from "./apikey";
import { getCurrentUser } from "./session";

/** Accès Premium pour une route : session du site (cookie) ou clé API Premium. */
export async function hasPremiumAccess(req: Request): Promise<boolean> {
  const user = await getCurrentUser();
  if (user?.effectiveTier === "PREMIUM") return true;
  const key = readApiKey(req);
  if (!key) return false;
  return (await resolveApiKey(key))?.tier === "PREMIUM";
}

export const premiumRequired = () =>
  Response.json(
    { ok: false, error: "premium_required", message: "Fonction Premium : connecte-toi avec un compte Premium ou utilise ta clé API." },
    { status: 403 },
  );
