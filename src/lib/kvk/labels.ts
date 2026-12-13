import { msg } from "@/i18n/translate";

/** Libellés traduisibles du niveau de confiance d'un pronostic. */
export const CONFIDENCE_LABEL: Record<"faible" | "moyenne" | "élevée", string> = {
  faible: msg("faible"),
  moyenne: msg("moyenne"),
  élevée: msg("élevée"),
};
