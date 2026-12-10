"use client";

import Link from "next/link";

/** Page d'erreur : propose de réessayer sans perdre la navigation. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="py-20 text-center">
      <div className="text-5xl font-bold text-gold">Oups</div>
      <p className="mt-3 text-dim">Cette page n&apos;a pas pu se charger. Les sources de données sont peut-être momentanément indisponibles.</p>
      <div className="mt-6 flex justify-center gap-3">
        <button type="button" onClick={() => retry()} className="rounded-xl bg-gold px-5 py-2 font-semibold text-bg">Réessayer</button>
        <Link href="/" className="rounded-xl border border-line px-5 py-2 hover:border-gold">Accueil</Link>
      </div>
    </div>
  );
}
