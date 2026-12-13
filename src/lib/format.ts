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

/**
 * `tag` : étiquette Intl de la langue d'affichage (getT().tag côté serveur,
 * useLocale().tag côté navigateur) ; français par défaut.
 */

/** Nombre entier lisible (2 654, 1 847 255 ; 1,847,255 en anglais). */
export function formatCount(v: bigint | number | null | undefined, tag = "fr-FR"): string {
  return v == null ? "—" : Number(v).toLocaleString(tag);
}

export function formatPercent(p: number, digits = 0, tag = "fr-FR"): string {
  return new Intl.NumberFormat(tag, { style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(p);
}

export function formatDate(d: Date | null | undefined, tag = "fr-FR"): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeZone: "UTC" }).format(d);
}

export function formatDateTime(d: Date | null | undefined, tag = "fr-FR"): string {
  if (!d) return "—";
  return `${new Intl.DateTimeFormat(tag, { dateStyle: "short", timeStyle: "short", timeZone: "UTC" }).format(d)} UTC`;
}

/** JSON.stringify ne sait pas sérialiser les BigInt : on les passe en string. */
export function toJSONSafe<T>(value: T): unknown {
  return JSON.parse(
    JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v)),
  );
}
