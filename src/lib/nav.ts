/**
 * Plan du site : chaque rubrique du menu regroupe les pages d'une même
 * intention. Une rubrique à une seule page est un lien direct ; les autres
 * ouvrent un menu déroulant et affichent des onglets en haut de leurs pages.
 */
export interface NavPage {
  href: string;
  label: string;
  /** Libellé court (mobile, onglets). */
  short?: string;
  desc: string;
  badge?: string;
}

export interface NavGroup {
  key: string;
  label: string;
  /** Page d'entrée de la rubrique (icône et lien de la barre mobile). */
  href: string;
  pages: NavPage[];
}

import { msg } from "@/i18n/translate";

export const NAV_GROUPS: NavGroup[] = [
  {
    key: "classements",
    label: msg("Classements"),
    href: "/rankings",
    pages: [
      { href: "/rankings", label: msg("Joueurs et alliances"), short: msg("Joueurs"), desc: msg("Les meilleurs gouverneurs et alliances") },
      { href: "/kingdoms", label: msg("Royaumes"), desc: msg("Puissance, progression et Elo KvK") },
      { href: "/transfers", label: msg("Transferts"), desc: msg("Qui arrive, qui part") },
      { href: "/islands", label: msg("Îles"), desc: msg("Prospérité, likes et bonus des îles"), badge: msg("nouveau") },
    ],
  },
  {
    key: "kvk",
    label: msg("KvK"),
    href: "/kvk",
    pages: [
      { href: "/kvk", label: msg("Salle de guerre"), desc: msg("Affiches, pronostics et historique") },
      { href: "/atelier", label: msg("Atelier de préparation"), short: msg("Atelier"), desc: msg("Prévision, planning et simulateur de points"), badge: msg("nouveau") },
      { href: "/kvk/predict", label: msg("Duel de royaumes"), short: msg("Duel"), desc: msg("Qui gagnerait entre deux royaumes") },
      { href: "/tyrant", label: msg("Flamedragon Tyrant"), short: msg("Tyrant"), desc: msg("Divisions, Tyrans régnants et Hall des Tyrans"), badge: msg("nouveau") },
    ],
  },
  { key: "calendrier", label: msg("Calendrier"), href: "/calendar", pages: [{ href: "/calendar", label: msg("Calendrier"), desc: msg("Événements de ton royaume") }] },
  { key: "codes", label: msg("Codes cadeaux"), href: "/gift-codes", pages: [{ href: "/gift-codes", label: msg("Codes cadeaux"), desc: msg("Les codes actifs à récupérer") }] },
  {
    key: "outils",
    label: msg("Outils"),
    href: "/compare",
    pages: [
      { href: "/compare", label: msg("Comparer deux joueurs"), short: msg("Comparer joueurs"), desc: msg("Puissance, héros et progression côte à côte") },
      { href: "/simulator", label: msg("Simulateur de combat"), short: msg("Simulateur"), desc: msg("Deux armées, héros et bonus : qui gagne ?"), badge: msg("nouveau") },
      { href: "/compare/kingdoms", label: msg("Comparer deux royaumes"), short: msg("Comparer royaumes"), desc: msg("Forces, top 100 et pronostic") },
      { href: "/status", label: msg("État des données"), desc: msg("Fraîcheur et couverture des relevés") },
    ],
  },
];

/** Page du menu correspondant à l'adresse : la plus précise l'emporte (/kvk/predict avant /kvk). */
export function matchPage(path: string): { group: NavGroup; page: NavPage } | null {
  let best: { group: NavGroup; page: NavPage } | null = null;
  for (const group of NAV_GROUPS) {
    for (const page of group.pages) {
      const hit = path === page.href || path.startsWith(`${page.href}/`);
      if (hit && (!best || page.href.length > best.page.href.length)) best = { group, page };
    }
  }
  return best;
}
