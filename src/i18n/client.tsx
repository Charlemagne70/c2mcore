"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useMemo, useTransition, type ReactNode } from "react";
import { DEFAULT_LOCALE, INTL_TAG, LOCALE_COOKIE, LOCALE_NAMES, LOCALES, type Locale } from "./config";
import { makeT, type Dict, type T } from "./translate";

const Ctx = createContext<{ locale: Locale; t: T }>({ locale: DEFAULT_LOCALE, t: makeT({}) });

/** Langue et traductions des composants du navigateur (posées par la mise en page). */
export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: Dict; children: ReactNode }) {
  const value = useMemo(() => ({ locale, t: makeT(messages) }), [locale, messages]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Traducteur côté navigateur. */
export const useT = () => useContext(Ctx).t;
/** Langue et étiquette Intl côté navigateur. */
export function useLocale(): { locale: Locale; tag: string } {
  const { locale } = useContext(Ctx);
  return { locale, tag: INTL_TAG[locale] };
}

/** Mémorise la langue choisie (1 an) et recharge la page dans cette langue. */
export function useSetLocale() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const set = (l: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = l;
    start(() => router.refresh());
  };
  return { set, pending };
}

/** Sélecteur de langue (menu, pied de page). */
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const { locale } = useLocale();
  const t = useT();
  const { set, pending } = useSetLocale();
  return (
    <label className={`relative inline-flex items-center ${className}`}>
      <span className="sr-only">{t("Langue")}</span>
      <span aria-hidden className="pointer-events-none absolute left-2.5 text-sm">🌐</span>
      <select
        value={locale}
        disabled={pending}
        onChange={(e) => set(e.target.value as Locale)}
        className="h-10 appearance-none rounded-lg border border-line bg-bg/60 pl-8 pr-3 text-sm text-ink transition hover:border-gold disabled:opacity-60"
      >
        {LOCALES.map((l) => (
          <option key={l} value={l} lang={l}>{LOCALE_NAMES[l]}</option>
        ))}
      </select>
    </label>
  );
}
