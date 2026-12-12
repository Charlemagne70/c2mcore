/** Formate une puissance du jeu : 1 234 567 890 -> "1.23B". */
export function formatPower(value: bigint | number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const n = Number(value);
  const abs = Math.abs(n);
  const units: [number, string][] = [
    [1e12, "T"],
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ];
  for (const [size, suffix] of units) {
    if (abs >= size) return `${(n / size).toFixed(abs >= size * 100 ? 0 : 2)}${suffix}`;
  }
  return String(n);
}

export function formatDelta(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${formatPower(Math.abs(value))}`;
}

/** Nombre entier lisible (2 654, 1 847 255). */
export function formatCount(v: bigint | number | null | undefined): string {
  return v == null ? "—" : Number(v).toLocaleString("fr-FR");
}

export function formatPercent(p: number, digits = 0): string {
  return `${(p * 100).toFixed(digits)} %`;
}

export function formatDate(d: Date | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" }).format(d);
}

export function formatDateTime(d: Date | null | undefined): string {
  if (!d) return "—";
  return `${new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "UTC" }).format(d)} UTC`;
}

/** JSON.stringify ne sait pas sérialiser les BigInt : on les passe en string. */
export function toJSONSafe<T>(value: T): unknown {
  return JSON.parse(
    JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v)),
  );
}
