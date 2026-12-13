import type { Locale } from "./config";
import type { Dict } from "./translate";
import de from "./messages/de.json";
import en from "./messages/en.json";
import es from "./messages/es.json";
import it from "./messages/it.json";
import ja from "./messages/ja.json";
import ko from "./messages/ko.json";
import pt from "./messages/pt.json";
import zh from "./messages/zh.json";
import keys from "./keys.json";

/** Dictionnaires complets (côté serveur). Le français n'a pas de dictionnaire : les clés sont déjà en français. */
export const MESSAGES: Record<Locale, Dict> = { fr: {}, en, es, pt, de, it, zh, ko, ja };

const CLIENT_KEYS: readonly string[] = keys.client;

/** Sous-dictionnaire des textes utilisés par les composants du navigateur (envoyé avec chaque page). */
export function clientMessages(locale: Locale): Dict {
  const all = MESSAGES[locale];
  const out: Record<string, string> = {};
  for (const k of CLIENT_KEYS) if (all[k] !== undefined) out[k] = all[k];
  return out;
}
