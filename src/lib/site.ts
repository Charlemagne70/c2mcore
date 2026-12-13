import { msg } from "@/i18n/translate";

/** Identité du site : à changer ici quand le nom définitif sera choisi. Textes traduits au rendu avec t(). */
export const SITE = {
  name: "C2M Core",
  short: "C2M",
  tagline: msg("Le QG des stats Kingshot"),
  description: msg("Profils joueurs, équipement, héros, royaumes, alliances, transferts et prédictions KvK pour Kingshot."),
} as const;
