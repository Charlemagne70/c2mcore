/**
 * Préparation KvK (5 jours) : thèmes, barème de points par objet et paliers.
 * Valeurs relevées auprès de la communauté ; celles marquées `estimate` sont
 * déduites et restent modifiables dans le simulateur.
 */

export type Day = 1 | 2 | 3 | 4 | 5;
export const DAYS: Day[] = [1, 2, 3, 4, 5];

export const DAY_INFO: Record<Day, { name: string; en: string; focus: string; tips: string[] }> = {
  1: {
    name: "Construction de la cité",
    en: "City Construction",
    focus: "Bâtiments, or vrai, talismans",
    tips: ["Lance tes améliorations de bâtiments et finis-les avec les accélérateurs.", "Or vrai trempé, or vrai et poussière rapportent ici comme aux jours 2 et 5."],
  },
  2: {
    name: "Compétences de base",
    en: "Basic Skills Up",
    focus: "Recherche, héros, maîtres",
    tips: ["Recherche + accélérateurs de recherche.", "Roulette des héros, fragments génériques, emblèmes et manuscrits de maître : jour 2 ou 3."],
  },
  3: {
    name: "Dressage des familiers",
    en: "Pet Training",
    focus: "Familiers, héros, talismans",
    tips: ["Marques de dressage et avancement des familiers : jour 3 ou 5.", "Les fragments non utilisés au jour 2 comptent encore ici."],
  },
  4: {
    name: "Développement des héros",
    en: "Hero Development",
    focus: "Entraînement des troupes, équipement des héros",
    tips: ["Chaque troupe entraînée compte : le T11 rapporte 1,7× plus que le T9.", "Les accélérateurs ne rapportent rien ce jour-là : garde-les pour les jours 1, 2 et 5.", "Mithril, widgets exclusifs et marteaux de forge : jour 4 ou 5."],
  },
  5: {
    name: "Gain de puissance",
    en: "Power Boost",
    focus: "Équipement du gouverneur, tout le reste",
    tips: ["Équipement du gouverneur : uniquement ce jour-là.", "Dernier jour (plus de 24 h) : écoule ce qu'il reste d'accélérateurs et de matériaux."],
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
}

const SPEED_DAYS: Day[] = [1, 2, 5];
const TG_DAYS: Day[] = [1, 2, 5];
const HERO_DAYS: Day[] = [2, 3];

export const ITEMS: PrepItem[] = [
  { key: "spConstruction", label: "Accélérateurs de construction", en: "Construction Speedup", unit: "heures", points: 30, days: SPEED_DAYS, group: "speedups", estimate: true, perMinuteFromHours: true },
  { key: "spResearch", label: "Accélérateurs de recherche", en: "Research Speedup", unit: "heures", points: 30, days: SPEED_DAYS, group: "speedups", estimate: true, perMinuteFromHours: true },
  { key: "spTraining", label: "Accélérateurs d'entraînement", en: "Training Speedup", unit: "heures", points: 30, days: SPEED_DAYS, group: "speedups", estimate: true, perMinuteFromHours: true },
  { key: "spLearning", label: "Accélérateurs d'apprentissage", en: "Learning Speedup", unit: "heures", points: 30, days: SPEED_DAYS, group: "speedups", estimate: true, perMinuteFromHours: true },
  { key: "speedGeneral", label: "Accélérateurs généraux", en: "General Speedup", unit: "heures", points: 30, days: SPEED_DAYS, group: "speedups", estimate: true, perMinuteFromHours: true },

  { key: "temperedTruegold", label: "Or vrai trempé", en: "Tempered Truegold", unit: "unités", points: 30_000, days: TG_DAYS, group: "truegold" },
  { key: "truegold", label: "Or vrai", en: "Truegold", unit: "unités", points: 2_000, days: TG_DAYS, group: "truegold" },
  { key: "truegoldDust", label: "Poussière d'or vrai", en: "Truegold Dust", unit: "unités", points: 1_000, days: TG_DAYS, group: "truegold" },

  { key: "roulette", label: "Tours de roulette des héros", en: "Hero Roulette", unit: "tours", points: 8_000, days: HERO_DAYS, group: "heroes" },
  { key: "masterEmblem", label: "Emblèmes de maître", en: "Master Emblem", unit: "unités", points: 6_000, days: HERO_DAYS, group: "heroes" },
  { key: "mythicShard", label: "Fragments génériques mythiques", en: "Mythic General Hero Shard", unit: "fragments", points: 3_040, days: HERO_DAYS, group: "heroes" },
  { key: "epicShard", label: "Fragments génériques épiques", en: "Epic General Hero Shard", unit: "fragments", points: 1_220, days: HERO_DAYS, group: "heroes" },
  { key: "rareShard", label: "Fragments génériques rares", en: "Rare General Hero Shard", unit: "fragments", points: 350, days: HERO_DAYS, group: "heroes" },
  { key: "manuscript", label: "Manuscrits de maître", en: "Master's Manuscript", unit: "unités", points: 60, days: HERO_DAYS, group: "heroes" },

  { key: "advTaming", label: "Marques de dressage avancées", en: "Advanced Taming Mark", unit: "unités", points: 15_000, days: [3, 5], group: "pets" },
  { key: "commonTaming", label: "Marques de dressage communes", en: "Common Taming Mark", unit: "unités", points: 1_150, days: [3, 5], group: "pets" },
  { key: "petAdvancement", label: "Avancement de familier", en: "Pet Advancement", unit: "points", points: 50, days: [3, 5], group: "pets", estimate: true },

  { key: "mithril", label: "Mithril", en: "Mithril", unit: "unités", points: 40_000, days: [4, 5], group: "gear" },
  { key: "widget", label: "Widgets exclusifs", en: "Exclusive Widget", unit: "unités", points: 8_000, days: [4, 5], group: "gear" },
  { key: "forgehammer", label: "Marteaux de forge", en: "Forgehammer", unit: "unités", points: 4_000, days: [4, 5], group: "gear" },
  { key: "govGearScore", label: "Score d'équipement du gouverneur", en: "Governor Gear Score", unit: "points de score", points: 36, days: [5], group: "gear", estimate: true },
  { key: "charmScore", label: "Score de talismans", en: "Governor Charm Score", unit: "points de score", points: 70, days: [1, 3, 4], group: "gear", estimate: true },

  { key: "intel", label: "Missions de renseignement", en: "Intel Mission", unit: "missions", points: 6_000, days: [1, 3, 5], group: "misc" },

  ...([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const).map((t) => ({
    key: `troopT${t}`,
    label: `Troupes T${t} entraînées`,
    en: `T${t} troops trained`,
    unit: "troupes",
    points: [3, 4, 5, 8, 12, 18, 25, 35, 45, 60, 75][t - 1],
    days: [4] as Day[],
    group: "troops" as const,
  })),
];

export const GROUP_LABEL: Record<PrepItem["group"], string> = {
  speedups: "Accélérateurs",
  truegold: "Or vrai",
  heroes: "Héros et maîtres",
  pets: "Familiers",
  gear: "Équipement et talismans",
  troops: "Troupes (jour 4)",
  misc: "Divers",
};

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
