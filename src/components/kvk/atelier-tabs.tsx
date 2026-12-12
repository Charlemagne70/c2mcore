"use client";

import { useEffect, useState, type ReactNode } from "react";

export interface AtelierTab { id: string; label: string; hint: string; content: ReactNode }

/** Onglets de l'atelier, synchronisés avec l'ancre de l'adresse (#prevision…). */
export function AtelierTabs({ tabs }: { tabs: AtelierTab[] }) {
  const [active, setActive] = useState(tabs[0].id);
  useEffect(() => {
    const sync = () => {
      const h = window.location.hash.slice(1);
      if (tabs.some((t) => t.id === h)) setActive(h);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [tabs]);

  return (
    <div className="space-y-6">
      <div role="tablist" className="sticky top-16 z-20 -mx-1 grid grid-cols-3 gap-1 rounded-2xl border border-line bg-elev/90 p-1 backdrop-blur-xl">
        {tabs.map((t, i) => {
          const on = t.id === active;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={on}
              onClick={() => {
                setActive(t.id);
                history.replaceState(null, "", `${location.pathname}${location.search}#${t.id}`);
              }}
              className={`rounded-xl px-2 py-2.5 text-left transition sm:px-4 ${on ? "bg-gold/15 ring-1 ring-gold/50" : "hover:bg-elev-2"}`}
            >
              <span className={`block text-[10px] font-semibold uppercase tracking-[0.2em] ${on ? "text-gold" : "text-dim"}`}>{String(i + 1).padStart(2, "0")}</span>
              <span className={`block text-sm font-semibold leading-tight sm:text-base ${on ? "text-ink" : "text-dim"}`}>{t.label}</span>
              <span className="hidden text-xs text-dim sm:block">{t.hint}</span>
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" hidden={t.id !== active} className="animate-rise">
          {t.content}
        </div>
      ))}
    </div>
  );
}
