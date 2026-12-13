import { msg, type T } from "@/i18n/translate";

/**
 * Préparation KvK (5 jours) : thèmes, barème de points par objet et paliers.
 * Valeurs relevées auprès de la communauté ; celles marquées `estimate` sont
 * déduites et restent modifiables dans le simulateur.
 */

export type Day = 1 | 2 | 3 | 4 | 5;
export const DAYS: Day[] = [1, 2, 3, 4, 5];

export const DAY_INFO: Record<Day, { name: string; en: string; focus: string; tips: string[] }> = {
  1: {
    name: msg("Construction de la cité"),
    en: "City Construction",
    focus: msg("Bâtiments, or vrai, talismans"),
    tips: [msg("Lance tes améliorations de bâtiments et finis-les avec les accélérateurs."), msg("Or vrai trempé, or vrai et poussière rapportent ici comme aux jours 2 et 5.")],
  },
  2: {
    name: msg("Compétences de base"),
    en: "Basic Skills Up",
    focus: msg("Recherche, héros, maîtres"),
    tips: [msg("Recherche + accélérateurs de recherche."), msg("Roulette des héros, fragments génériques, emblèmes et manuscrits de maître : jour 2 ou 3.")],
  },
  3: {
    name: msg("Dressage des familiers"),
    en: "Pet Training",
    focus: msg("Familiers, héros, talismans"),
    tips: [msg("Marques de dressage et avancement des familiers : jour 3 ou 5."), msg("Les fragments non utilisés au jour 2 comptent encore ici.")],
  },
  4: {
    name: msg("Développement des héros"),
    en: "Hero Development",
    focus: msg("Entraînement des troupes, équipement des héros"),
    tips: [msg("Chaque troupe entraînée compte : le T11 rapporte 1,7× plus que le T9."), msg("Les accélérateurs ne rapportent rien ce jour-là : garde-les pour les jours 1, 2 et 5."), msg("Mithril, widgets exclusifs et marteaux de forge : jour 4 ou 5.")],
  },
  5: {
    name: msg("Gain de puissance"),
    en: "Power Boost",
    focus: msg("Équipement du gouverneur, tout le reste"),
    tips: [msg("Équipement du gouverneur : uniquement ce jour-là."), msg("Dernier jour (plus de 24 h) : écoule ce qu'il reste d'accélérateurs et de matériaux.")],
  },
};

/** Paliers de récompenses par jour (points cumulés du jour). */
export const MILESTONES: Record<Day, [number, number, number]> = {
  1: [30_000, 100_000, 200_000],
  2: [40_000, 120_000, 270_000],
  3: [80_000, 150_000, 300_000],
  4: [80_000, 150_000, 300_000],
  5: [40_000, 130_000, 250_000],
};

export interface PrepItem {
  key: string;
  label: string;
  /** Nom anglais du jeu, pour s'y retrouver. */
  en: string;
  unit: string;
  points: number;
  days: Day[];
  group: "speedups" | "truegold" | "heroes" | "pets" | "gear" | "troops" | "misc";
  /** Valeur déduite, pas confirmée. */
  estimate?: boolean;
  /** Les accélérateurs se saisissent en heures, comptés à la minute. */
  perMinuteFromHours?: boolean;
  /** Niveau de troupe (T1 à T11) pour les lignes « Troupes Tn entraînées ». */
  tier?: number;
}

const SPEED_DAYS: Day[] = [1, 2, 5];
const TG_DAYS: Day[] = [1, 2, 5];
const HERO_DAYS: Day[] = [2, 3];

export const ITEMS: PrepItem[] = [
  { key: "spConstruction", label: msg("Accélérateurs de construction"), en: "Construction Speedup", unit: msg("heures"), points: 30, days: SPEED_DAYS, group: "speedups", estimate: true, perMinuteFromHours: true },
  { key: "spResearch", label: msg("Accélérateurs de recherche"), en: "Research Speedup", unit: msg("heures"), points: 30, days: SPEED_DAYS, group: "speedups", estimate: true, perMinuteFromHours: true },
  { key: "spTraining", label: msg("Accélérateurs d'entraînement"), en: "Training Speedup", unit: msg("heures"), points: 30, days: SPEED_DAYS, group: "speedups", estimate: true, perMinuteFromHours: true },
  { key: "spLearning", label: msg("Accélérateurs d'apprentissage"), en: "Learning Speedup", unit: msg("heures"), points: 30, days: SPEED_DAYS, group: "speedups", estimate: true, perMinuteFromHours: true },
  { key: "speedGeneral", label: msg("Accélérateurs généraux"), en: "General Speedup", unit: msg("heures"), points: 30, days: SPEED_DAYS, group: "speedups", estimate: true, perMinuteFromHours: true },

  { key: "temperedTruegold", label: msg("Or vrai trempé"), en: "Tempered Truegold", unit: msg("unités"), points: 30_000, days: TG_DAYS, group: "truegold" },
  { key: "truegold", label: msg("Or vrai"), en: "Truegold", unit: msg("unités"), points: 2_000, days: TG_DAYS, group: "truegold" },
  { key: "truegoldDust", label: msg("Poussière d'or vrai"), en: "Truegold Dust", unit: msg("unités"), points: 1_000, days: TG_DAYS, group: "truegold" },

  { key: "roulette", label: msg("Tours de roulette des héros"), en: "Hero Roulette", unit: msg("tours"), points: 8_000, days: HERO_DAYS, group: "heroes" },
  { key: "masterEmblem", label: msg("Emblèmes de maître"), en: "Master Emblem", unit: msg("unités"), points: 6_000, days: HERO_DAYS, group: "heroes" },
  { key: "mythicShard", label: msg("Fragments génériques mythiques"), en: "Mythic General Hero Shard", unit: msg("fragments"), points: 3_040, days: HERO_DAYS, group: "heroes" },
  { key: "epicShard", label: msg("Fragments génériques épiques"), en: "Epic General Hero Shard", unit: msg("fragments"), points: 1_220, days: HERO_DAYS, group: "heroes" },
  { key: "rareShard", label: msg("Fragments génériques rares"), en: "Rare General Hero Shard", unit: msg("fragments"), points: 350, days: HERO_DAYS, group: "heroes" },
  { key: "manuscript", label: msg("Manuscrits de maître"), en: "Master's Manuscript", unit: msg("unités"), points: 60, days: HERO_DAYS, group: "heroes" },

  { key: "advTaming", label: msg("Marques de dressage avancées"), en: "Advanced Taming Mark", unit: msg("unités"), points: 15_000, days: [3, 5], group: "pets" },
  { key: "commonTaming", label: msg("Marques de dressage communes"), en: "Common Taming Mark", unit: msg("unités"), points: 1_150, days: [3, 5], group: "pets" },
  { key: "petAdvancement", label: msg("Avancement de familier"), en: "Pet Advancement", unit: msg("points"), points: 50, days: [3, 5], group: "pets", estimate: true },

  { key: "mithril", label: msg("Mithril"), en: "Mithril", unit: msg("unités"), points: 40_000, days: [4, 5], group: "gear" },
  { key: "widget", label: msg("Widgets exclusifs"), en: "Exclusive Widget", unit: msg("unités"), points: 8_000, days: [4, 5], group: "gear" },
  { key: "forgehammer", label: msg("Marteaux de forge"), en: "Forgehammer", unit: msg("unités"), points: 4_000, days: [4, 5], group: "gear" },
  { key: "govGearScore", label: msg("Score d'équipement du gouverneur"), en: "Governor Gear Score", unit: msg("points de score"), points: 36, days: [5], group: "gear", estimate: true },
  { key: "charmScore", label: msg("Score de talismans"), en: "Governor Charm Score", unit: msg("points de score"), points: 70, days: [1, 3, 4], group: "gear", estimate: true },

  { key: "intel", label: msg("Missions de renseignement"), en: "Intel Mission", unit: msg("missions"), points: 6_000, days: [1, 3, 5], group: "misc" },

  ...([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const).map((t) => ({
    key: `troopT${t}`,
    label: `Troupes T${t} entraînées`,
    tier: t,
    en: `T${t} troops trained`,
    unit: msg("troupes"),
    points: [3, 4, 5, 8, 12, 18, 25, 35, 45, 60, 75][t - 1],
    days: [4] as Day[],
    group: "troops" as const,
  })),
];

export const GROUP_LABEL: Record<PrepItem["group"], string> = {
  speedups: msg("Accélérateurs"),
  truegold: msg("Or vrai"),
  heroes: msg("Héros et maîtres"),
  pets: msg("Familiers"),
  gear: msg("Équipement et talismans"),
  troops: msg("Troupes (jour 4)"),
  misc: msg("Divers"),
};

/** Unités au singulier, pour « pts / unité ». */
export const UNIT_ONE: Record<string, string> = {
  heures: msg("heure"),
  unités: msg("unité"),
  tours: msg("tour"),
  fragments: msg("fragment"),
  points: msg("point"),
  "points de score": msg("point de score"),
  missions: msg("mission"),
  troupes: msg("troupe"),
};

/** Libellé traduit d'un objet (les troupes sont générées : T1 à T11). */
export function itemLabel(i: PrepItem, t: T): string {
  return i.tier != null ? t("Troupes T{n} entraînées", { n: i.tier }) : t(i.label);
}

export type Inventory = Record<string, number>;
export type Points = Record<string, number>;

/** Points d'une quantité saisie (accélérateurs : heures → minutes). */
export function unitPoints(item: PrepItem, points: Points) {
  const p = points[item.key] ?? item.points;
  return item.perMinuteFromHours ? p * 60 : p;
}

export interface Allocation {
  /** Quantité de chaque objet à utiliser chaque jour. */
  plan: Record<Day, { key: string; qty: number; points: number }[]>;
  totals: Record<Day, number>;
  /** Nombre de paliers atteints par jour (0 à 3). */
  reached: Record<Day, number>;
  grandTotal: number;
}

/**
 * Répartit l'inventaire sur les 5 jours pour franchir le plus de paliers :
 * d'abord les objets d'un seul jour, puis les objets flexibles, palier par
 * palier, en commençant par les jours où il manque le moins. Le surplus va au
 * jour autorisé le moins rempli.
 */
export function allocate(inv: Inventory, points: Points = {}): Allocation {
  const totals: Record<Day, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const plan: Allocation["plan"] = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  const spend = (item: PrepItem, day: Day, qty: number) => {
    if (qty <= 0) return;
    const pts = qty * unitPoints(item, points);
    totals[day] += pts;
    const row = plan[day].find((r) => r.key === item.key);
    if (row) {
      row.qty += qty;
      row.points += pts;
    } else plan[day].push({ key: item.key, qty, points: pts });
  };

  const items = ITEMS.filter((i) => (inv[i.key] ?? 0) > 0 && unitPoints(i, points) > 0);
  const left = new Map(items.map((i) => [i.key, Math.max(0, inv[i.key] ?? 0)]));

  // 1. Objets d'un seul jour
  for (const i of items.filter((i) => i.days.length === 1)) {
    spend(i, i.days[0], left.get(i.key)!);
    left.set(i.key, 0);
  }

  // 2. Objets flexibles, les plus contraints et les plus gros d'abord, palier par palier
  const flexible = items
    .filter((i) => i.days.length > 1)
    .sort((a, b) => a.days.length - b.days.length || unitPoints(b, points) - unitPoints(a, points));
  for (const level of [0, 1, 2] as const) {
    for (const i of flexible) {
      const p = unitPoints(i, points);
      const days = [...i.days].sort((a, b) => MILESTONES[a][level] - totals[a] - (MILESTONES[b][level] - totals[b]));
      for (const d of days) {
        const deficit = MILESTONES[d][level] - totals[d];
        const have = left.get(i.key)!;
        if (deficit <= 0 || have <= 0) continue;
        const qty = Math.min(have, i.perMinuteFromHours ? Math.ceil((deficit / p) * 60) / 60 : Math.ceil(deficit / p));
        spend(i, d, qty);
        left.set(i.key, have - qty);
      }
    }
  }

  // 3. Surplus : jour autorisé le moins rempli (classement du jour)
  for (const i of flexible) {
    const have = left.get(i.key)!;
    if (have <= 0) continue;
    const d = [...i.days].sort((a, b) => totals[a] - totals[b])[0];
    spend(i, d, have);
    left.set(i.key, 0);
  }

  const reached = Object.fromEntries(DAYS.map((d) => [d, MILESTONES[d].filter((m) => totals[d] >= m).length])) as Record<Day, number>;
  return { plan, totals, reached, grandTotal: DAYS.reduce((s, d) => s + totals[d], 0) };
}

/** Dates estimées des 5 jours : ils précèdent la bataille, de minuit à minuit UTC. */
export function prepDays(battleAt: Date): { day: Day; start: Date; end: Date }[] {
  const battleDay = Math.floor(battleAt.getTime() / 86_400_000) * 86_400_000;
  return DAYS.map((d) => {
    const start = new Date(battleDay - (6 - d) * 86_400_000);
    return { day: d, start, end: new Date(start.getTime() + 86_400_000) };
  });
}
