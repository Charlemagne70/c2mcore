/**
 * Langues du site. Les textes sont écrits en français dans le code et servent
 * de clés : une traduction manquante retombe sur le français.
 */
export const LOCALES = ["fr", "en", "es", "pt", "de", "it", "zh", "ko", "ja"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fr";
export const LOCALE_COOKIE = "c2m_lang";

export const LOCALE_NAMES: Record<Locale, string> = {
  fr: "Français",
  en: "English",
  es: "Español",
  pt: "Português",
  de: "Deutsch",
  it: "Italiano",
  zh: "中文",
  ko: "한국어",
  ja: "日本語",
};

/** Étiquette Intl (dates, nombres) de chaque langue. */
export const INTL_TAG: Record<Locale, string> = {
  fr: "fr-FR",
  en: "en-US",
  es: "es-ES",
  pt: "pt-BR",
  de: "de-DE",
  it: "it-IT",
  zh: "zh-CN",
  ko: "ko-KR",
  ja: "ja-JP",
};

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);

/** Meilleure langue du site pour un en-tête Accept-Language (« de-CH,de;q=0.9,en;q=0.8 »). */
export function matchLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;
  const wanted = acceptLanguage
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = Number(params.find((p) => p.trim().startsWith("q="))?.split("=")[1] ?? 1);
      return { lang: tag.trim().toLowerCase().split("-")[0], q: Number.isFinite(q) ? q : 0, i };
    })
    .filter((w) => w.lang && w.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i);
  return wanted.map((w) => w.lang).find(isLocale) ?? DEFAULT_LOCALE;
}
