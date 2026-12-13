"use client";

import { useState } from "react";
import { useLocale, useT } from "@/i18n/client";

export interface RankRow {
  key: string;
  label: string;
  group: string;
  value: string;
  rank: number | null;
  heroName?: string | null;
  /** Date si la position date de plus de 2 jours. */
  oldDate?: string | null;
  /** Rang mondial, si connu. */
  globalRank?: number | null;
  globalTotal?: number | null;
}

function rankTone(rank: number | null) {
  if (!rank) return "border-line text-dim";
  if (rank <= 3) return "border-gold bg-gold text-bg shadow-md shadow-gold/30";
  if (rank <= 10) return "border-gold/60 bg-gold/15 text-gold";
  if (rank <= 50) return "border-line bg-elev-2 text-ink";
  return "border-line text-dim";
}

/** Classements du joueur : filtre par catégorie, tri par rang, jauge de position dans le top 100. */
export function RankBoard({ rows, groups }: { rows: RankRow[]; groups: { group: string; label: string }[] }) {
  const t = useT();
  const { tag } = useLocale();
  const [filter, setFilter] = useState<string>("all");
  const [sort, setSort] = useState<"cat" | "best">("cat");
  const present = groups.filter((g) => rows.some((r) => r.group === g.group));
  const shown = rows
    .filter((r) => filter === "all" || r.group === filter)
    .sort((a, b) => (sort === "best" ? (a.rank ?? 999) - (b.rank ?? 999) : 0));
  const top10 = rows.filter((r) => r.rank && r.rank <= 10).length;
  const best = [...rows].filter((r) => r.rank).sort((a, b) => a.rank! - b.rank!)[0];

  return (
    <div>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Highlight label={t("Classements suivis")} value={String(rows.length)} />
        <Highlight label={t("Dans le top 10")} value={String(top10)} gold={top10 > 0} />
        <Highlight label={t("Meilleure position")} value={best ? `#${best.rank}` : "—"} hint={best?.label} gold={!!best && best.rank! <= 10} />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("Catégorie")}>
          {[{ group: "all", label: t("Tout") }, ...present.map((g) => ({ ...g, label: t(g.label) }))].map((g) => (
            <button
              key={g.group}
              type="button"
              role="radio"
              aria-checked={filter === g.group}
              onClick={() => setFilter(g.group)}
              className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                filter === g.group ? "border-gold bg-gold/15 font-semibold text-gold" : "border-line text-dim hover:border-gold/40 hover:text-ink"
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setSort(sort === "cat" ? "best" : "cat")}
          className="rounded-lg border border-line px-3 py-1 text-xs text-dim transition-colors hover:border-gold/40 hover:text-ink"
        >
          {t("Trier :")} {sort === "cat" ? t("par catégorie") : t("meilleurs rangs d'abord")}
        </button>
      </div>

      <ul className="grid gap-x-8 lg:grid-cols-2">
        {shown.map((r) => (
          <li key={r.key} className="group flex items-center gap-3 border-b border-line/50 py-2.5">
            <span className={`num inline-flex h-8 w-12 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${rankTone(r.rank)}`}>
              {r.rank ? `#${r.rank}` : "100+"}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-sm text-ink">
                  {r.label}
                  {r.heroName && <span className="text-gold"> · {r.heroName}</span>}
                </span>
                <span className="num shrink-0 text-sm font-semibold text-ink">{r.value}</span>
              </div>
              {/* Position dans le top 100 : plus le repère est à droite, mieux c'est. */}
              <div className="relative mt-1.5 h-1 rounded-full bg-line/70" title={r.rank ? t("#{rank} du royaume", { rank: r.rank }) : t("Hors top 100")}>
                {r.rank && (
                  <div
                    className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-elev transition-transform group-hover:scale-125 ${
                      r.rank <= 10 ? "bg-gold" : "bg-series-a"
                    }`}
                    style={{ left: `${((101 - r.rank) / 100) * 100}%` }}
                  />
                )}
              </div>
              {(r.globalRank || r.oldDate) && (
                <div className="mt-1 text-[11px] text-dim">
                  {r.globalRank && <>🌍 {t("#{rank} mondial", { rank: r.globalRank.toLocaleString(tag) })}{r.globalTotal ? ` ${t("sur {n}", { n: r.globalTotal.toLocaleString(tag) })}` : ""}</>}
                  {r.globalRank && r.oldDate && " · "}
                  {r.oldDate && t("relevé le {date}", { date: r.oldDate })}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-dim">{t("Jauge : position dans le top 100 du royaume, de la 100e place (à gauche) à la 1re (à droite).")}</p>
    </div>
  );
}

function Highlight({ label, value, hint, gold }: { label: string; value: string; hint?: string; gold?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-elev-2/60 px-4 py-3">
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${gold ? "text-gold" : "text-ink"}`}>{value}</div>
      {hint && <div className="truncate text-xs text-dim">{hint}</div>}
    </div>
  );
}
