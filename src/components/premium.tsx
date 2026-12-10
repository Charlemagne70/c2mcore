import Link from "next/link";
import { Card, td, th, trow } from "@/components/ui";
import type { CurrentUser } from "@/lib/auth/session";
import { API_LIMITS } from "@/lib/ratelimit";

const n = (v: number) => v.toLocaleString("fr-FR");

const FEATURES: { label: string; free: string; premium: string }[] = [
  { label: "Fiches joueurs, royaumes, alliances, classements", free: "✔", premium: "✔" },
  { label: "KvK : affiches et résultats", free: "✔", premium: "✔" },
  { label: "Simulateur KvK détaillé et comparaison de royaumes", free: "—", premium: "✔" },
  { label: "Export CSV des rosters d'alliance", free: "—", premium: "✔" },
  { label: "Clé API personnelle", free: "—", premium: "✔" },
  {
    label: "Requêtes API",
    free: `${n(API_LIMITS.anonymous.perMinute)}/min · ${n(API_LIMITS.anonymous.perDay)}/jour (par IP)`,
    premium: `${n(API_LIMITS.PREMIUM.perMinute)}/min · ${n(API_LIMITS.PREMIUM.perDay)}/jour`,
  },
];

export function FeatureTable() {
  return (
    <table className="w-full text-sm">
      <thead><tr><th className={th}>Fonction</th><th className={`${th} text-center`}>Gratuit</th><th className={`${th} text-center text-gold`}>Premium</th></tr></thead>
      <tbody>
        {FEATURES.map((f) => (
          <tr key={f.label} className={trow}>
            <td className={td}>{f.label}</td>
            <td className={`${td} text-center text-dim`}>{f.free}</td>
            <td className={`${td} text-center`}>{f.premium}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}


/**
 * Bloc affiché à la place d'une fonction Premium : invite à se connecter ou
 * à passer Premium selon l'état du visiteur.
 */
export function PremiumGate({ user, feature, next }: { user: CurrentUser | null; feature: string; next: string }) {
  return (
    <Card title="Fonction Premium">
      <p className="text-ink">{feature} est réservé aux membres <span className="font-semibold text-gold">Premium</span>.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {user ? (
          <Link href="/account" className="inline-flex h-10 items-center rounded-lg bg-gold px-4 text-sm font-semibold text-bg hover:brightness-110">Voir l&apos;offre Premium</Link>
        ) : (
          <a href={`/auth/discord?next=${encodeURIComponent(next)}`} className="inline-flex h-10 items-center rounded-lg bg-[#5865F2] px-4 text-sm font-semibold text-white hover:brightness-110">Se connecter avec Discord</a>
        )}
        <Link href="/account" className="inline-flex h-10 items-center text-sm text-dim hover:text-ink">Comparer Gratuit et Premium →</Link>
      </div>
    </Card>
  );
}
