"use client";

import { useState } from "react";
import { formatCount, formatPercent, formatPower } from "@/lib/format";
import { useLocale, useT } from "@/i18n/client";
import type { T } from "@/i18n/translate";

export interface PowerPart {
  key: string;
  label: string;
  value: number;
  /** Part de la puissance totale (0..1). */
  share: number | null;
  /** Rang dans le royaume ; null = hors top 100. */
  rank: number | null;
  /** Rang mondial et nombre de joueurs classés. */
  globalRank?: number | null;
  globalTotal?: number | null;
  sub?: string;
}

/** « top 7 % » : part des joueurs classés devant ou à égalité. */
const topPct = (rank: number, total: number, tag: string) => {
  const p = (rank / total) * 100;
  return `top ${p < 1 ? p.toLocaleString(tag, { maximumFractionDigits: 1 }) : Math.ceil(p)} %`;
};

/**
 * Répartition de la puissance : barres classées d'une seule teinte (plus de
 * 6 parts : plus lisible qu'un anneau). Survol ou focus = mise en avant d'une
 * part ; bascule entre part de la puissance, rang dans le royaume et rang mondial.
 */
export function PowerBreakdown({ parts, rest, total }: { parts: PowerPart[]; rest: number | null; total: number | null }) {
  const t: T = useT();
  const { tag } = useLocale();
  const [mode, setMode] = useState<"share" | "rank" | "world">("share");
  const hasWorld = parts.some((p) => p.globalRank);
  const [focus, setFocus] = useState<string | null>(null);
  const max = Math.max(...parts.map((p) => p.value), rest ?? 0, 1);
  const rows = [...parts, ...(rest != null && rest > 0 ? [{ key: "rest", label: t("Non détaillé"), value: rest, share: total ? rest / total : null, rank: null }] : [])];
  const known = total ? parts.reduce((s, p) => s + p.value, 0) / total : null;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-dim">
          {known != null && (
            <>
              <span className="num text-lg font-bold text-ink">{formatPercent(Math.min(1, known), 0, tag)}</span> {t("de la puissance expliqués")}
            </>
          )}
        </div>
        <div role="radiogroup" aria-label={t("Affichage")} className="flex rounded-lg border border-line bg-bg/40 p-0.5 text-xs">
          {(
            [
              ["share", t("Part de la puissance")],
              ["rank", t("Rang dans le royaume")],
              ...(hasWorld ? [["world", t("Rang mondial")]] : []),
            ] as [typeof mode, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={mode === k}
              onClick={() => setMode(k)}
              className={`rounded-md px-3 py-1.5 transition-colors ${mode === k ? "bg-elev-2 font-semibold text-ink" : "text-dim hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ul className="space-y-1" onMouseLeave={() => setFocus(null)}>
        {rows.map((p) => {
          const isRest = p.key === "rest";
          const dim = focus != null && focus !== p.key;
          const gr = "globalRank" in p ? p.globalRank : null;
          const gt = "globalTotal" in p ? p.globalTotal : null;
          const width =
            mode === "share" ? p.value / max
            : mode === "world" ? (gr && gt ? Math.max(0, 1 - (gr - 1) / gt) : 0)
            : p.rank ? (101 - p.rank) / 100 : 0;
          return (
            <li
              key={p.key}
              tabIndex={0}
              onMouseEnter={() => setFocus(p.key)}
              onFocus={() => setFocus(p.key)}
              onBlur={() => setFocus(null)}
              aria-label={`${p.label} : ${formatPower(p.value)}${p.share != null ? `, ${t("{pct} de la puissance", { pct: formatPercent(p.share, 1, tag) })}` : ""}${p.rank ? `, ${t("rang {rank} du royaume", { rank: p.rank })}` : ""}${gr ? `, ${t("rang {rank} mondial", { rank: gr })}` : ""}`}
              className={`grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 rounded-lg px-2 py-2 outline-none transition-[opacity,background-color] duration-200 sm:grid-cols-[minmax(0,12rem)_1fr_auto] ${
                dim ? "opacity-40" : ""
              } ${focus === p.key ? "bg-elev-2/80" : ""} focus-visible:ring-2 focus-visible:ring-gold/60`}
            >
              <div className="min-w-0">
                <div className={`truncate text-sm ${isRest ? "text-dim" : "font-medium text-ink"}`}>{p.label}</div>
                {"sub" in p && p.sub && <div className="truncate text-[11px] text-dim">{p.sub}</div>}
              </div>
              <div className="h-2.5 rounded-full bg-line/70">
                {width > 0 && (
                  <div
                    className={`h-2.5 rounded-full transition-[width] duration-500 ease-out ${isRest ? "bg-dim/40" : "bg-series-a"}`}
                    style={{ width: `${Math.max(1.5, width * 100)}%` }}
                  />
                )}
              </div>
              <div className="num w-28 text-right text-sm">
                {mode === "share" ? (
                  <>
                    <span className={isRest ? "text-dim" : "font-semibold text-ink"}>{formatPower(p.value)}</span>
                    {p.share != null && <span className="ml-2 text-xs text-dim">{formatPercent(p.share, p.share < 0.1 ? 1 : 0, tag)}</span>}
                  </>
                ) : isRest ? (
                  <span className="text-dim">—</span>
                ) : mode === "world" ? (
                  gr ? (
                    <span className="flex flex-col items-end leading-tight">
                      <span className="font-semibold text-ink">#{formatCount(gr, tag)}</span>
                      {gt && <span className="text-[11px] text-dim">{topPct(gr, gt, tag)}</span>}
                    </span>
                  ) : (
                    <span className="text-dim">—</span>
                  )
                ) : (
                  <span className={p.rank && p.rank <= 10 ? "font-bold text-gold" : "font-semibold text-ink"}>{p.rank ? `#${p.rank}` : "100+"}</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
