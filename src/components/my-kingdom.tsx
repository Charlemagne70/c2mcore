"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useT } from "@/i18n/client";

/** « Mon royaume », mémorisé dans ce navigateur (rien n'est envoyé au serveur). */
const KEY = "c2m:my-kingdom";
const EVENT = "c2m:my-kingdom";

const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
};
const read = () => {
  try {
    const n = Number(localStorage.getItem(KEY));
    return Number.isInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
};

export function useMyKingdom(): number | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

export function setMyKingdom(kid: number | null) {
  try {
    if (kid) localStorage.setItem(KEY, String(kid));
    else localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(EVENT));
  } catch {
    /* navigation privée : sans conséquence */
  }
}

/**
 * Choix du royaume du calendrier : sans ?kid dans l'adresse, ouvre directement
 * le royaume mémorisé ; chaque choix devient « mon royaume ».
 */
export function KingdomPicker({ current }: { current: number | null }) {
  const router = useRouter();
  const path = usePathname();
  const t = useT();
  const mine = useMyKingdom();
  const [value, setValue] = useState(current ? String(current) : "");

  useEffect(() => {
    if (current) setMyKingdom(current);
    else if (mine) router.replace(`${path}?kid=${mine}`, { scroll: false });
  }, [current, mine, path, router]);

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(value.replace(/\D/g, ""));
        if (n > 0) router.push(`${path}?kid=${n}`, { scroll: false });
      }}
    >
      <label className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-gold">#</span>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode="numeric"
          placeholder={t("N° de royaume")}
          aria-label={t("N° de royaume")}
          className="num h-10 w-40 rounded-lg border border-line bg-bg/70 pl-7 pr-3 text-sm placeholder:text-dim focus:border-gold focus:outline-none"
        />
      </label>
      <button className="btn-gold h-10 rounded-lg px-4 text-sm">{t("Afficher")}</button>
      {mine && mine !== current && (
        <button type="button" onClick={() => router.push(`${path}?kid=${mine}`, { scroll: false })} className="h-10 rounded-lg border border-line px-3 text-sm text-dim hover:border-gold hover:text-gold">
          ★ {t("Mon royaume #{id}", { id: mine })}
        </button>
      )}
      {current && mine === current && <span className="text-xs text-gold">★ {t("mémorisé comme ton royaume")}</span>}
    </form>
  );
}
