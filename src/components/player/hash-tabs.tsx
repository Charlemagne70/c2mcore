"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { useT } from "@/i18n/client";

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

/**
 * Onglets instantanés : tous les panneaux sont rendus côté serveur, l'onglet
 * actif suit l'ancre de l'URL (#heros), donc il se partage et survit au rechargement.
 */
export function HashTabs({ tabs, panels }: {
  tabs: { key: string; label: string; badge?: ReactNode }[];
  panels: ReactNode[];
}) {
  const tr = useT();
  const hash = useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "");
  const active = tabs.some((t) => t.key === hash) ? hash : tabs[0].key;

  return (
    <div>
      <nav
        role="tablist"
        aria-label={tr("Sections de la fiche")}
        className="sticky top-2 z-20 -mx-1 mb-6 flex gap-1 overflow-x-auto rounded-2xl border border-line bg-elev/85 p-1 text-sm shadow-lg shadow-black/30 backdrop-blur"
      >
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <a
              key={t.key}
              href={`#${t.key}`}
              role="tab"
              aria-selected={on}
              onClick={(e) => {
                // Pas de saut de défilement : on remplace l'ancre et on prévient l'écouteur.
                e.preventDefault();
                history.replaceState(null, "", `#${t.key}`);
                window.dispatchEvent(new HashChangeEvent("hashchange"));
              }}
              className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 transition-colors ${
                on ? "bg-gold font-semibold text-bg shadow-md shadow-gold/20" : "text-dim hover:bg-elev-2 hover:text-ink"
              }`}
            >
              {t.label}
              {t.badge != null && (
                <span className={`num rounded-full px-1.5 text-[11px] font-bold ${on ? "bg-bg/20 text-bg" : "bg-elev-2 text-dim"}`}>{t.badge}</span>
              )}
            </a>
          );
        })}
      </nav>
      {tabs.map((t, i) => (
        <div key={t.key} role="tabpanel" hidden={t.key !== active} className="animate-rise space-y-6">
          {panels[i]}
        </div>
      ))}
    </div>
  );
}
