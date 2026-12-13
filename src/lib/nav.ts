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

export const NAV_GROUPS: NavGroup[] = [
  {
    key: "classements",
    label: "Classements",
    href: "/rankings",
    pages: [
      { href: "/rankings", label: "Joueurs et alliances", short: "Joueurs", desc: "Les meilleurs gouverneurs et alliances" },
      { href: "/kingdoms", label: "Royaumes", desc: "Puissance, progression et Elo KvK" },
      { href: "/transfers", label: "Transferts", desc: "Qui arrive, qui part" },
      { href: "/islands", label: "Îles", desc: "Prospérité, likes et bonus des îles", badge: "nouveau" },
    ],
  },
  {
    key: "kvk",
    label: "KvK",
    href: "/kvk",
    pages: [
      { href: "/kvk", label: "Salle de guerre", desc: "Affiches, pronostics et historique" },
      { href: "/atelier", label: "Atelier de préparation", short: "Atelier", desc: "Prévision, planning et simulateur de points", badge: "nouveau" },
      { href: "/kvk/predict", label: "Duel de royaumes", short: "Duel", desc: "Qui gagnerait entre deux royaumes" },
      { href: "/tyrant", label: "Flamedragon Tyrant", short: "Tyrant", desc: "Divisions, Tyrans régnants et Hall des Tyrans", badge: "nouveau" },
    ],
  },
  { key: "calendrier", label: "Calendrier", href: "/calendar", pages: [{ href: "/calendar", label: "Calendrier", desc: "Événements de ton royaume" }] },
  { key: "codes", label: "Codes cadeaux", href: "/gift-codes", pages: [{ href: "/gift-codes", label: "Codes cadeaux", desc: "Les codes actifs à récupérer" }] },
  {
    key: "outils",
    label: "Outils",
    href: "/compare",
    pages: [
      { href: "/compare", label: "Comparer deux joueurs", short: "Comparer joueurs", desc: "Puissance, héros et progression côte à côte" },
      { href: "/simulator", label: "Simulateur de combat", short: "Simulateur", desc: "Deux armées, héros et bonus : qui gagne ?", badge: "nouveau" },
      { href: "/compare/kingdoms", label: "Comparer deux royaumes", short: "Comparer royaumes", desc: "Forces, top 100 et pronostic" },
      { href: "/status", label: "État des données", desc: "Fraîcheur et couverture des relevés" },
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
