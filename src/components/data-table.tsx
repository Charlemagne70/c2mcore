"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AllianceFlag, Avatar } from "@/components/icons";
import { formatDate, formatPercent, formatPower } from "@/lib/format";
import { useLocale, useT } from "@/i18n/client";

/** Valeurs de cellule sérialisables (passées depuis un composant serveur). */
export type PlayerRef = { id: string; nickname: string; avatarUrl?: string | null; allianceId?: string | null; allianceTag?: string | null };
export type AllianceRef = { id: string; tag: string; name: string; flagUrl?: string | null };
export type Cell = string | number | null | PlayerRef | AllianceRef;
export type Row = Record<string, Cell>;

export interface Column {
  key: string;
  label: string;
  kind: "text" | "int" | "power" | "percent" | "date" | "kingdom" | "player" | "alliance";
  /** Masquée sur mobile. */
  wide?: boolean;
  sortable?: boolean;
}

const NUMERIC = new Set<Column["kind"]>(["int", "power", "percent", "date", "kingdom"]);

function sortValue(v: Cell, kind: Column["kind"]): number | string {
  if (v == null) return kind === "text" || kind === "player" || kind === "alliance" ? "" : -Infinity;
  if (kind === "player") return (v as PlayerRef).nickname.toLowerCase();
  if (kind === "alliance") return (v as AllianceRef).tag.toLowerCase();
  if (kind === "date") return typeof v === "string" ? Date.parse(v) : (v as number);
  return typeof v === "number" ? v : String(v).toLowerCase();
}

const SEARCHABLE = new Set<Column["kind"]>(["text", "kingdom", "player", "alliance"]);

/** Texte filtrable d'une ligne : seulement les colonnes texte (pas les nombres de puissance). */
function searchText(row: Row, columns: Column[]): string {
  return columns
    .filter((c) => SEARCHABLE.has(c.kind))
    .map((c) => {
      const v = row[c.key];
      if (v == null) return "";
      if (typeof v !== "object") return c.kind === "kingdom" ? `#${v} ${v}` : String(v);
      return "nickname" in v ? `${v.nickname} ${v.id} ${v.allianceTag ?? ""}` : `${v.tag} ${v.name}`;
    })
    .join(" ")
    .toLowerCase();
}

function renderCell(v: Cell, kind: Column["kind"], tag: string) {
  if (v == null || v === "") return <span className="text-dim">—</span>;
  switch (kind) {
    case "power":
      return formatPower(v as number);
    case "int":
      return (v as number).toLocaleString(tag);
    case "percent":
      return formatPercent(v as number, 0, tag);
    case "date":
      return <span className="text-dim">{formatDate(new Date(v as string), tag)}</span>;
    case "kingdom":
      return (
        <Link href={`/kingdoms/${v}`} className="num inline-flex rounded-md border border-gold/35 bg-gradient-to-b from-gold/20 to-gold/5 px-1.5 py-0.5 text-xs font-bold text-gold-hi shadow-[0_0_12px_-4px_var(--gold)] transition hover:border-gold">
          #{v as number}
        </Link>
      );
    case "player": {
      const p = v as PlayerRef;
      return (
        <span className="flex items-center gap-2.5">
          <Avatar src={p.avatarUrl} name={p.nickname} size="sm" />
          <span className="truncate">
            {p.allianceTag && (p.allianceId ? <Link href={`/alliances/${p.allianceId}`} className="font-semibold text-ink/80 hover:text-gold">[{p.allianceTag}] </Link> : <span className="text-ink/80">[{p.allianceTag}] </span>)}
            <Link href={`/players/${p.id}`} className="hover:text-gold">{p.nickname}</Link>
          </span>
        </span>
      );
    }
    case "alliance": {
      const a = v as AllianceRef;
      return (
        <Link href={`/alliances/${a.id}`} className="flex items-center gap-2 hover:text-gold">
          <AllianceFlag src={a.flagUrl} tag={a.tag} />
          <span className="font-semibold">[{a.tag}]</span>
          <span className="truncate text-dim">{a.name}</span>
        </Link>
      );
    }
    default:
      return String(v);
  }
}

/**
 * Tableau interactif : tri par colonne, filtre texte, filtre par valeur
 * (`facet`, ex. alliance) et pagination, entièrement côté navigateur.
 */
export function DataTable({
  columns,
  rows,
  initialSort,
  pageSize = 50,
  facet,
  placeholder,
  empty,
  rank = true,
}: {
  columns: Column[];
  rows: Row[];
  initialSort?: { key: string; desc?: boolean };
  pageSize?: number;
  /** Colonne proposée en liste déroulante (valeurs distinctes). */
  facet?: { key: string; label: string };
  placeholder?: string;
  empty?: string;
  rank?: boolean;
}) {
  const t = useT();
  const { tag } = useLocale();
  placeholder ??= t("Filtrer…");
  empty ??= t("Aucune ligne.");
  const [query, setQuery] = useState("");
  const [facetValue, setFacetValue] = useState("");
  const [sort, setSort] = useState(initialSort ?? { key: columns[0].key, desc: true });
  const [page, setPage] = useState(0);

  const facetOptions = useMemo(() => {
    if (!facet) return [];
    const col = columns.find((c) => c.key === facet.key);
    const values = new Map<string, string>();
    for (const r of rows) {
      const v = r[facet.key];
      if (v == null) continue;
      if (col?.kind === "player") {
        const t = (v as PlayerRef).allianceTag;
        if (t) values.set(t, t);
      } else if (col?.kind === "alliance") values.set((v as AllianceRef).tag, `[${(v as AllianceRef).tag}] ${(v as AllianceRef).name}`);
      else values.set(String(v), col?.kind === "kingdom" ? `#${v}` : String(v));
    }
    const numeric = col?.kind === "kingdom" || col?.kind === "int";
    return [...values.entries()].sort((a, b) => (numeric ? Number(a[0]) - Number(b[0]) : a[1].localeCompare(b[1])));
  }, [rows, facet, columns]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const col = columns.find((c) => c.key === sort.key);
    const kind = col?.kind ?? "text";
    let out = rows;
    if (facet && facetValue) {
      const fcol = columns.find((c) => c.key === facet.key);
      out = out.filter((r) => {
        const v = r[facet.key];
        if (v == null) return false;
        if (fcol?.kind === "player") return (v as PlayerRef).allianceTag === facetValue;
        if (fcol?.kind === "alliance") return (v as AllianceRef).tag === facetValue;
        return String(v) === facetValue;
      });
    }
    if (q) out = out.filter((r) => searchText(r, columns).includes(q));
    return [...out].sort((a, b) => {
      const x = sortValue(a[sort.key], kind);
      const y = sortValue(b[sort.key], kind);
      const c = x < y ? -1 : x > y ? 1 : 0;
      return sort.desc ? -c : c;
    });
  }, [rows, query, facet, facetValue, sort, columns]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages - 1);
  const slice = filtered.slice(current * pageSize, (current + 1) * pageSize);

  const toggleSort = (c: Column) => {
    if (c.sortable === false) return;
    setSort((s) => (s.key === c.key ? { key: c.key, desc: !s.desc } : { key: c.key, desc: NUMERIC.has(c.kind) }));
    setPage(0);
  };

  const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-dim";
  const td = "px-3 py-2";

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-9 w-full max-w-xs rounded-lg border border-line bg-bg/70 px-3 text-sm placeholder:text-dim focus:border-gold focus:outline-none"
        />
        {facet && facetOptions.length > 1 && (
          <select
            value={facetValue}
            onChange={(e) => {
              setFacetValue(e.target.value);
              setPage(0);
            }}
            aria-label={facet.label}
            className="h-9 max-w-56 rounded-lg border border-line bg-bg/70 px-2 text-sm"
          >
            <option value="">{t("{label} : toutes", { label: facet.label })}</option>
            {facetOptions.map(([v, label]) => (
              <option key={v} value={v}>{label}</option>
            ))}
          </select>
        )}
        <span className="ml-auto text-xs text-dim">{filtered.length > 1 ? t("{n} lignes", { n: filtered.length.toLocaleString(tag) }) : t("{n} ligne", { n: filtered.length.toLocaleString(tag) })}</span>
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-dim">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                {rank && <th className={th}>#</th>}
                {columns.map((c) => {
                  const active = sort.key === c.key;
                  return (
                    <th key={c.key} className={`${th} ${NUMERIC.has(c.kind) && c.kind !== "kingdom" ? "text-right" : ""} ${c.wide ? "hidden md:table-cell" : ""}`} aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined}>
                      {c.sortable === false ? c.label : (
                        <button onClick={() => toggleSort(c)} className={`uppercase tracking-wider hover:text-ink ${active ? "text-gold" : ""}`}>
                          {c.label}{active ? (sort.desc ? " ▾" : " ▴") : ""}
                        </button>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {slice.map((r, i) => (
                <tr key={i + current * pageSize} className="border-t border-line/70 hover:bg-elev-2/60">
                  {rank && <td className={`${td} num w-10 text-dim`}>{current * pageSize + i + 1}</td>}
                  {columns.map((c) => (
                    <td key={c.key} className={`${td} ${NUMERIC.has(c.kind) && c.kind !== "kingdom" ? "num text-right" : ""} ${c.wide ? "hidden md:table-cell" : ""}`}>
                      {renderCell(r[c.key], c.kind, tag)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="mt-3 flex items-center justify-end gap-2 text-sm">
          <button disabled={current === 0} onClick={() => setPage(current - 1)} className="rounded-lg border border-line px-3 py-1 disabled:opacity-40">←</button>
          <span className="num text-dim">{current + 1} / {pages}</span>
          <button disabled={current >= pages - 1} onClick={() => setPage(current + 1)} className="rounded-lg border border-line px-3 py-1 disabled:opacity-40">→</button>
        </div>
      )}
    </div>
  );
}
