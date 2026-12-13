import Link from "next/link";
import { Avatar } from "@/components/icons";
import { Card, PageTitle, StatTile, td, th, trow } from "@/components/ui";
import { prisma } from "@/lib/db";
import { discordConfig } from "@/lib/auth/discord";
import { getCurrentUser } from "@/lib/auth/session";
import { formatDate, formatDateTime } from "@/lib/format";
import { API_LIMITS } from "@/lib/ratelimit";
import { FeatureTable } from "@/components/premium";
import { revokeKeyAction } from "./actions";
import { KeyCreator } from "./key-creator";
import { getT } from "@/i18n/server";
import { msg } from "@/i18n/translate";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Mon compte") };
}

const ERRORS: Record<string, string> = {
  login: msg("La connexion a expiré ou a été refusée : réessaie."),
  discord: msg("Discord n'a pas répondu correctement : réessaie dans un instant."),
  disabled: msg("La connexion Discord n'est pas encore configurée sur ce serveur."),
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const user = await getCurrentUser();
  const { t, tag } = await getT();
  const n = (v: number) => v.toLocaleString(tag);

  if (!user) {
    return (
      <div className="space-y-6">
        <PageTitle kicker={t("Compte")} title={t("Connexion")}>
          {t("Connecte-toi avec Discord pour accéder à ton compte et aux fonctions Premium.")}
        </PageTitle>
        {error && ERRORS[error] && <p className="text-sm text-critical">{t(ERRORS[error])}</p>}
        <Card>
          {discordConfig() ? (
            <a href="/auth/discord?next=/account" className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#5865F2] px-5 font-semibold text-white hover:brightness-110">
              {t("Se connecter avec Discord")}
            </a>
          ) : (
            <p className="text-sm text-dim">{t(ERRORS.disabled)}</p>
          )}
          <p className="mt-3 text-xs text-dim">{t("Nous ne lisons que ton identifiant, ton pseudo et ton avatar Discord.")}</p>
        </Card>
        <Card title={t("Gratuit ou Premium")}><FeatureTable /></Card>
      </div>
    );
  }

  const premium = user.effectiveTier === "PREMIUM";
  const keys = premium
    ? await prisma.apiKey.findMany({ where: { userId: user.id, revokedAt: null }, orderBy: { createdAt: "desc" } })
    : [];

  return (
    <div className="space-y-6">
      <PageTitle kicker={t("Compte")} title={<span className="flex items-center gap-3"><Avatar src={user.avatarUrl} name={user.username} size="lg" />{user.username}</span>}>
        {t("Membre depuis le {date}", { date: formatDate(user.createdAt, tag) })}
        {user.isAdmin && <> · <Link href="/admin" className="text-gold hover:underline">{t("Administration")}</Link></>}
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatTile label={t("Niveau")} value={premium ? <span className="text-gold">Premium</span> : t("Gratuit")} hint={premium ? (user.premiumUntil ? t("jusqu'au {date}", { date: formatDate(user.premiumUntil, tag) }) : t("sans échéance")) : undefined} />
        <StatTile label={t("Requêtes API / jour")} value={n(premium ? API_LIMITS.PREMIUM.perDay : API_LIMITS.anonymous.perDay)} hint={premium ? t("par clé") : t("par adresse IP, sans clé")} />
        <StatTile label={t("Clés actives")} value={premium ? keys.length : "—"} />
      </div>

      {premium ? (
        <Card title={t("Clés API")}>
          <KeyCreator />
          {keys.length > 0 && (
            <table className="mt-4 w-full text-sm">
              <thead><tr><th className={th}>{t("Nom")}</th><th className={th}>{t("Clé")}</th><th className={th}>{t("Créée")}</th><th className={th}>{t("Dernier usage")}</th><th className={th} /></tr></thead>
              <tbody>
                {keys.map((k) => (
                  <tr key={k.id} className={trow}>
                    <td className={td}>{k.name}</td>
                    <td className={`${td} font-mono text-dim`}>{k.prefix}…</td>
                    <td className={`${td} text-dim`}>{formatDate(k.createdAt, tag)}</td>
                    <td className={`${td} text-dim`}>{k.lastUsedAt ? formatDateTime(k.lastUsedAt, tag) : t("jamais")}</td>
                    <td className={`${td} text-right`}>
                      <form action={revokeKeyAction}><input type="hidden" name="id" value={k.id} /><button className="text-critical hover:underline">{t("Révoquer")}</button></form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-4 text-xs text-dim">
            {t("Utilisation :")} <code className="text-ink">curl -H &quot;Authorization: Bearer c2m_…&quot; {process.env.APP_URL ?? ""}/api/v1/kingdoms/265</code>
          </p>
        </Card>
      ) : (
        <Card title={t("Passer Premium")}>
          <FeatureTable />
          <p className="mt-4 text-sm text-dim">{t("Le paiement en ligne arrive bientôt. En attendant, contacte l'équipe C2M Core sur Discord pour activer le Premium.")}</p>
        </Card>
      )}

      <form action="/auth/logout" method="post">
        <button className="text-sm text-dim hover:text-ink">{t("Se déconnecter")}</button>
      </form>
    </div>
  );
}
