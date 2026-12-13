import Link from "next/link";
import { getT } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getT();
  return (
    <div className="py-20 text-center">
      <div className="text-6xl font-bold text-gold">404</div>
      <p className="mt-3 text-dim">{t("Cette page n'existe pas ou ce joueur n'est pas encore indexé.")}</p>
      <Link href="/" className="mt-6 inline-block rounded-xl bg-gold px-5 py-2 font-semibold text-bg">{t("Retour à l'accueil")}</Link>
    </div>
  );
}
