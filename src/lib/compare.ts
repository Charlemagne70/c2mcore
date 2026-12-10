/** Comparaison générique de deux entités sur une liste de métriques. */

export interface MetricDef<T> {
  key: string;
  label: string;
  get: (x: T) => number | null | undefined;
  /** true si une valeur plus basse est meilleure (ex. morts). */
  lowerIsBetter?: boolean;
}

export interface MetricRow {
  key: string;
  label: string;
  a: number | null;
  b: number | null;
  diff: number | null;
  /** Part de A dans A+B, pour la barre de comparaison (0..1). */
  shareA: number | null;
  leader: "a" | "b" | "tie" | null;
}

export function compareMetrics<T>(a: T, b: T, metrics: MetricDef<T>[]): MetricRow[] {
  return metrics.map((m) => {
    const va = m.get(a) ?? null;
    const vb = m.get(b) ?? null;
    if (va === null || vb === null) {
      return { key: m.key, label: m.label, a: va, b: vb, diff: null, shareA: null, leader: null };
    }
    const total = va + vb;
    let leader: MetricRow["leader"] = "tie";
    if (va !== vb) leader = (va > vb) !== !!m.lowerIsBetter ? "a" : "b";
    return {
      key: m.key,
      label: m.label,
      a: va,
      b: vb,
      diff: va - vb,
      shareA: total > 0 ? va / total : null,
      leader,
    };
  });
}

export function scoreboard(rows: MetricRow[]) {
  return rows.reduce(
    (acc, r) => {
      if (r.leader === "a") acc.a += 1;
      else if (r.leader === "b") acc.b += 1;
      return acc;
    },
    { a: 0, b: 0 },
  );
}
