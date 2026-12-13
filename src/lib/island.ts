/**
 * Bonus des îles : libellés français, groupes d'affichage et lecture du JSON
 * stocké (PlayerIsland.bonuses).
 */

export interface IslandBonus {
  id: number;
  name: string | null;
  /** Centièmes de % si percent (1250 = +12,5 %), sinon valeur brute. */
  value: number;
  percent: boolean;
}

export type BonusGroup = "combat" | "speed" | "gather" | "other";

const BONUSES: Record<number, [string, BonusGroup]> = {
  10101: ["Attaque de l'infanterie", "combat"],
  10102: ["Défense de l'infanterie", "combat"],
  10105: ["Attaque de la cavalerie", "combat"],
  10106: ["Défense de la cavalerie", "combat"],
  10109: ["Attaque des archers", "combat"],
  10110: ["Défense des archers", "combat"],
  10113: ["Attaque des troupes", "combat"],
  10114: ["Défense des troupes", "combat"],
  10115: ["Létalité des troupes", "combat"],
  10116: ["Santé des troupes", "combat"],
  10403: ["Marche de chasse en solo", "speed"],
  10404: ["Vitesse de recherche", "speed"],
  10406: ["Vitesse de construction", "speed"],
  10408: ["Vitesse de soin", "speed"],
  10410: ["Vitesse d'entraînement", "speed"],
  10423: ["Vitesse de marche des troupes", "speed"],
  10418: ["Vitesse de collecte", "gather"],
  10419: ["Collecte de pain", "gather"],
  10420: ["Collecte de bois", "gather"],
  10421: ["Collecte de pierre", "gather"],
  10422: ["Extraction de fer", "gather"],
  10506: ["Capacité de déploiement", "other"],
};

export const BONUS_GROUPS: { key: BonusGroup; label: string }[] = [
  { key: "combat", label: "Combat" },
  { key: "speed", label: "Vitesses" },
  { key: "gather", label: "Collecte" },
  { key: "other", label: "Autres" },
];

/** Ordre d'affichage : celui du tableau ci-dessus, inconnus à la fin. */
const ORDER = new Map(Object.keys(BONUSES).map((id, i) => [Number(id), i]));

export function bonusLabel(b: Pick<IslandBonus, "id" | "name">) {
  return BONUSES[b.id]?.[0] ?? b.name ?? `Bonus ${b.id}`;
}

export function bonusGroup(id: number): BonusGroup {
  return BONUSES[id]?.[1] ?? "other";
}

/** « +12,5 % » ou « +5 000 ». */
export function formatBonus(b: Pick<IslandBonus, "value" | "percent">) {
  if (b.percent) return `+${(b.value / 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
  return `+${b.value.toLocaleString("fr-FR")}`;
}

/** Bonus valides d'une valeur JSON stockée, dans l'ordre d'affichage. */
export function readBonuses(v: unknown): IslandBonus[] {
  if (!Array.isArray(v)) return [];
  return v
    .flatMap((x): IslandBonus[] => {
      if (!x || typeof x !== "object") return [];
      const o = x as Record<string, unknown>;
      const id = Number(o.id);
      const value = Number(o.value);
      if (!Number.isInteger(id) || !Number.isFinite(value)) return [];
      return [{ id, value, name: typeof o.name === "string" ? o.name : null, percent: o.percent !== false }];
    })
    .sort((a, b) => (ORDER.get(a.id) ?? 999) - (ORDER.get(b.id) ?? 999) || a.id - b.id);
}

/** Identifiants des bonus connus, pour comparer deux îles ligne à ligne. */
export const KNOWN_BONUS_IDS = Object.keys(BONUSES).map(Number);
