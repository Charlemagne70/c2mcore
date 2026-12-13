import { cookies, headers } from "next/headers";
import { cache } from "react";
import { DEFAULT_LOCALE, INTL_TAG, isLocale, LOCALE_COOKIE, matchLocale, type Locale } from "./config";
import { MESSAGES } from "./messages";
import { makeT, type T } from "./translate";

/** Langue de la requête : choix mémorisé (cookie), sinon langue du navigateur, sinon français. */
export const getLocale = cache(async (): Promise<Locale> => {
  try {
    const chosen = (await cookies()).get(LOCALE_COOKIE)?.value;
    if (isLocale(chosen)) return chosen;
    return matchLocale((await headers()).get("accept-language"));
  } catch {
    return DEFAULT_LOCALE; // hors requête (tâches de fond)
  }
});

/** Traducteur de la requête et sa langue. */
export const getT = cache(async (): Promise<{ t: T; locale: Locale; tag: string }> => {
  const locale = await getLocale();
  return { t: makeT(MESSAGES[locale]), locale, tag: INTL_TAG[locale] };
});
