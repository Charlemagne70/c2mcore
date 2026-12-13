/** Squelette affiché pendant le chargement d'une page. */
import { getT } from "@/i18n/server";

export default async function Loading() {
  const { t } = await getT();
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label={t("Chargement")}>
      <div className="space-y-3">
        <div className="h-3 w-24 rounded bg-elev-2" />
        <div className="h-8 w-72 rounded bg-elev-2" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-20 rounded-xl bg-elev" />)}
      </div>
      <div className="h-72 rounded-2xl bg-elev" />
    </div>
  );
}
