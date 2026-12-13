import Link from "next/link";
import { Avatar } from "@/components/icons";
import { getCurrentUser } from "@/lib/auth/session";
import { getT } from "@/i18n/server";

/** Coin connexion de l'en-tête : bouton Discord, ou avatar + niveau. */
export async function UserMenu() {
  const [user, { t }] = await Promise.all([getCurrentUser(), getT()]);
  if (!user) {
    return (
      <Link href="/account" className="whitespace-nowrap rounded-lg border border-line px-3 py-1.5 text-sm text-dim hover:border-gold hover:text-ink">
        {t("Connexion")}
      </Link>
    );
  }
  return (
    <Link href="/account" className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-elev" title={t("Mon compte")}>
      <Avatar src={user.avatarUrl} name={user.username} />
      <span className="hidden max-w-28 truncate text-sm lg:inline">{user.username}</span>
      {user.effectiveTier === "PREMIUM" && <span className="rounded bg-gold/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold">Premium</span>}
    </Link>
  );
}
