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

export const metadata = { title: "Mon compte" };

const ERRORS: Record<string, string> = {
  login: "La connexion a expiré ou a été refusée : réessaie.",
  discord: "Discord n'a pas répondu correctement : réessaie dans un instant.",
  disabled: "La connexion Discord n'est pas encore configurée sur ce serveur.",
};

const n = (v: number) => v.toLocaleString("fr-FR");

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div className="space-y-6">
        <PageTitle kicker="Compte" title="Connexion">
          Connecte-toi avec Discord pour accéder à ton compte et aux fonctions Premium.
        </PageTitle>
        {error && ERRORS[error] && <p className="text-sm text-critical">{ERRORS[error]}</p>}
        <Card>
          {discordConfig() ? (
            <a href="/auth/discord?next=/account" className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#5865F2] px-5 font-semibold text-white hover:brightness-110">
              Se connecter avec Discord
            </a>
          ) : (
            <p className="text-sm text-dim">{ERRORS.disabled}</p>
          )}
          <p className="mt-3 text-xs text-dim">Nous ne lisons que ton identifiant, ton pseudo et ton avatar Discord.</p>
        </Card>
        <Card title="Gratuit ou Premium"><FeatureTable /></Card>
      </div>
    );
  }

  const premium = user.effectiveTier === "PREMIUM";
  const keys = premium
    ? await prisma.apiKey.findMany({ where: { userId: user.id, revokedAt: null }, orderBy: { createdAt: "desc" } })
    : [];

  return (
    <div className="space-y-6">
      <PageTitle kicker="Compte" title={<span className="flex items-center gap-3"><Avatar src={user.avatarUrl} name={user.username} size="lg" />{user.username}</span>}>
        Membre depuis le {formatDate(user.createdAt)}
        {user.isAdmin && <> · <Link href="/admin" className="text-gold hover:underline">Administration</Link></>}
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatTile label="Niveau" value={premium ? <span className="text-gold">Premium</span> : "Gratuit"} hint={premium ? (user.premiumUntil ? `jusqu'au ${formatDate(user.premiumUntil)}` : "sans échéance") : undefined} />
        <StatTile label="Requêtes API / jour" value={n(premium ? API_LIMITS.PREMIUM.perDay : API_LIMITS.anonymous.perDay)} hint={premium ? "par clé" : "par adresse IP, sans clé"} />
        <StatTile label="Clés actives" value={premium ? keys.length : "—"} />
      </div>

      {premium ? (
        <Card title="Clés API">
          <KeyCreator />
          {keys.length > 0 && (
            <table className="mt-4 w-full text-sm">
              <thead><tr><th className={th}>Nom</th><th className={th}>Clé</th><th className={th}>Créée</th><th className={th}>Dernier usage</th><th className={th} /></tr></thead>
              <tbody>
                {keys.map((k) => (
                  <tr key={k.id} className={trow}>
                    <td className={td}>{k.name}</td>
                    <td className={`${td} font-mono text-dim`}>{k.prefix}…</td>
                    <td className={`${td} text-dim`}>{formatDate(k.createdAt)}</td>
                    <td className={`${td} text-dim`}>{k.lastUsedAt ? formatDateTime(k.lastUsedAt) : "jamais"}</td>
                    <td className={`${td} text-right`}>
                      <form action={revokeKeyAction}><input type="hidden" name="id" value={k.id} /><button className="text-critical hover:underline">Révoquer</button></form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-4 text-xs text-dim">
            Utilisation : <code className="text-ink">curl -H &quot;Authorization: Bearer c2m_…&quot; {process.env.APP_URL ?? ""}/api/v1/kingdoms/265</code>
          </p>
        </Card>
      ) : (
        <Card title="Passer Premium">
          <FeatureTable />
          <p className="mt-4 text-sm text-dim">Le paiement en ligne arrive bientôt. En attendant, contacte l&apos;équipe C2M Core sur Discord pour activer le Premium.</p>
        </Card>
      )}

      <form action="/auth/logout" method="post">
        <button className="text-sm text-dim hover:text-ink">Se déconnecter</button>
      </form>
    </div>
  );
}
