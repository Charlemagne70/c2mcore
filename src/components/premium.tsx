import Link from "next/link";
import { Card, td, th, trow } from "@/components/ui";
import type { CurrentUser } from "@/lib/auth/session";
import { API_LIMITS } from "@/lib/ratelimit";
import { getT } from "@/i18n/server";
import { msg } from "@/i18n/translate";

const FEATURES: { label: string; free: string; premium: string }[] = [
  { label: msg("Fiches joueurs, royaumes, alliances, classements"), free: "✔", premium: "✔" },
  { label: msg("KvK : affiches et résultats"), free: "✔", premium: "✔" },
  { label: msg("Simulateur KvK détaillé et comparaison de royaumes"), free: "—", premium: "✔" },
  { label: msg("Export CSV des rosters d'alliance"), free: "—", premium: "✔" },
  { label: msg("Clé API personnelle"), free: "—", premium: "✔" },
];

export async function FeatureTable() {
  const { t, tag } = await getT();
  const n = (v: number) => v.toLocaleString(tag);
  const rows = [
    ...FEATURES.map((f) => ({ ...f, label: t(f.label) })),
    {
      label: t("Requêtes API"),
      free: t("{min}/min · {day}/jour (par IP)", { min: n(API_LIMITS.anonymous.perMinute), day: n(API_LIMITS.anonymous.perDay) }),
      premium: t("{min}/min · {day}/jour", { min: n(API_LIMITS.PREMIUM.perMinute), day: n(API_LIMITS.PREMIUM.perDay) }),
    },
  ];
  return (
    <div className="-mx-1 overflow-x-auto px-1">
    <table className="w-full text-sm">
      <thead><tr><th className={th}>{t("Fonction")}</th><th className={`${th} text-center`}>{t("Gratuit")}</th><th className={`${th} text-center text-gold`}>Premium</th></tr></thead>
      <tbody>
        {rows.map((f) => (
          <tr key={f.label} className={trow}>
            <td className={td}>{f.label}</td>
            <td className={`${td} text-center text-dim`}>{f.free}</td>
            <td className={`${td} text-center`}>{f.premium}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}


/**
 * Bloc affiché à la place d'une fonction Premium : invite à se connecter ou
 * à passer Premium selon l'état du visiteur.
 */
export async function PremiumGate({ user, feature, next }: { user: CurrentUser | null; feature: string; next: string }) {
  const { t } = await getT();
  return (
    <Card title={t("Fonction Premium")}>
      <p className="text-ink">{t("{feature} : réservé aux membres Premium.", { feature: t(feature) })}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {user ? (
          <Link href="/account" className="inline-flex h-10 items-center rounded-lg bg-gold px-4 text-sm font-semibold text-bg hover:brightness-110">{t("Voir l'offre Premium")}</Link>
        ) : (
          <a href={`/auth/discord?next=${encodeURIComponent(next)}`} className="inline-flex h-10 items-center rounded-lg bg-[#5865F2] px-4 text-sm font-semibold text-white hover:brightness-110">{t("Se connecter avec Discord")}</a>
        )}
        <Link href="/account" className="inline-flex h-10 items-center text-sm text-dim hover:text-ink">{t("Comparer Gratuit et Premium →")}</Link>
      </div>
    </Card>
  );
}
