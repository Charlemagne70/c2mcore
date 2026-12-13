"use client";

import { useId, useMemo, useRef, useState } from "react";
import { formatDate, formatPower } from "@/lib/format";
import { useLocale, useT } from "@/i18n/client";
import { msg } from "@/i18n/translate";

export interface Series {
  name: string;
  /** Points [horodatage ms, valeur], triés par date. */
  points: [number, number][];
}

// Ordre fixe validé daltonisme sur la surface sombre (bleu, orange, aqua, jaune, magenta).
const COLORS = ["var(--series-a)", "var(--series-b)", "var(--series-c)", "var(--series-d)", "var(--series-e)"];
function formatPowerDigits(v: number, digits: number): string {
  const abs = Math.abs(v);
  for (const [size, suffix] of [[1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]] as const) {
    if (abs >= size) return `${(v / size).toFixed(digits)}${suffix}`;
  }
  return String(Math.round(v));
}

const RANGES = [
  { key: "7", label: msg("7 j"), ms: 7 * 86_400_000 },
  { key: "30", label: msg("30 j"), ms: 30 * 86_400_000 },
  { key: "90", label: msg("90 j"), ms: 90 * 86_400_000 },
  { key: "365", label: msg("1 an"), ms: 365 * 86_400_000 },
  { key: "all", label: msg("Tout"), ms: Infinity },
] as const;

/** Valeur d'une série à l'instant t : dernier point connu à cette date. */
function valueAt(points: [number, number][], t: number): number | null {
  let lo = 0;
  let hi = points.length - 1;
  if (hi < 0 || points[0][0] > t) return null;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (points[mid][0] <= t) lo = mid;
    else hi = mid - 1;
  }
  return points[lo][1];
}

/**
 * Courbes d'évolution interactives : choix de la période, survol avec ligne
 * verticale et valeurs de chaque série à la date pointée.
 */
export function TimeChart({ series, label, height = 260, unit = "power" }: { series: Series[]; label: string; height?: number; unit?: "power" | "int" }) {
  const tr = useT();
  const { tag } = useLocale();
  const format = unit === "int" ? (v: number) => Math.round(v).toLocaleString(tag) : formatPower;
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("all");
  const [hover, setHover] = useState<number | null>(null);
  const gid = useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement>(null);

  const allT = series.flatMap((s) => s.points.map((p) => p[0]));
  const tMax = allT.length ? Math.max(...allT) : 0;
  const span = RANGES.find((r) => r.key === range)!.ms;
  const tMin = Math.max(allT.length ? Math.min(...allT) : 0, tMax - span);

  const visible = useMemo(
    () =>
      series.map((s) => {
        const pts = s.points.filter((p) => p[0] >= tMin);
        // Garde le point précédant la fenêtre pour que la courbe parte du bord.
        const before = s.points.filter((p) => p[0] < tMin).at(-1);
        return { ...s, pts: before ? [[tMin, before[1]] as [number, number], ...pts] : pts };
      }),
    [series, tMin],
  );

  const totalPoints = visible.reduce((n, s) => n + s.pts.length, 0);
  if (series.every((s) => s.points.length < 2)) {
    return <p className="text-sm text-dim">{tr("Pas encore assez d'historique pour tracer une courbe : elle se remplit à chaque synchro quotidienne.")}</p>;
  }

  const W = 1000;
  const H = height;
  const pad = { l: 72, r: 16, t: 14, b: 28 };
  const ys = visible.flatMap((s) => s.pts.map((p) => p[1]));
  const yMin = ys.length ? Math.min(...ys) : 0;
  const yMax = ys.length ? Math.max(...ys) : 1;
  const ySpan = yMax - yMin || Math.abs(yMax) || 1;
  const lo = Math.max(0, yMin - ySpan * 0.12);
  const hi = yMax + ySpan * 0.12;
  const x0 = tMin;
  const x1 = tMax > tMin ? tMax : tMin + 1;
  const sx = (t: number) => pad.l + ((t - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const sy = (v: number) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * (H - pad.t - pad.b);
  const ticks = [lo, lo + (hi - lo) / 3, lo + (2 * (hi - lo)) / 3, hi];
  // Petits écarts (ex. 12.531B → 12.534B) : on ajoute des décimales jusqu'à ce que les graduations se distinguent.
  const tickLabel = (() => {
    if (unit === "int") return format;
    for (const digits of [2, 3, 4, 5]) {
      const f = (v: number) => formatPowerDigits(v, digits);
      if (new Set(ticks.map(f)).size === ticks.length) return f;
    }
    return format;
  })();

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const t = x0 + ((x - pad.l) / (W - pad.l - pad.r)) * (x1 - x0);
    // Aimante sur la date de mesure la plus proche.
    let best = t;
    let dist = Infinity;
    for (const s of visible) for (const p of s.pts) if (Math.abs(p[0] - t) < dist) { dist = Math.abs(p[0] - t); best = p[0]; }
    setHover(Math.min(x1, Math.max(x0, best)));
  };

  const hx = hover != null ? sx(hover) : null;
  const tipLeft = hx != null ? `${(hx / W) * 100}%` : "0";

  return (
    <figure>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <div className="flex gap-1" role="group" aria-label={tr("Période")}>
          {RANGES.map((r) => (
            <button
              key={r.key}
              onClick={() => setRange(r.key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${range === r.key ? "bg-gold/15 text-gold shadow-[inset_0_0_0_1px_#e8b84a55]" : "text-dim hover:text-ink"}`}
            >
              {tr(r.label)}
            </button>
          ))}
        </div>
        {series.length > 1 && (
          <ul className="flex flex-wrap gap-3 text-xs">
            {series.map((s, i) => (
              <li key={s.name} className="flex items-center gap-1.5">
                <span className="h-2 w-3 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />
                {s.name}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full touch-none select-none"
          role="img"
          aria-label={label}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            {visible.map((s, i) => (
              <linearGradient key={s.name} id={`${gid}-area-${i}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={COLORS[i % COLORS.length]} stopOpacity={0.32} />
                <stop offset="1" stopColor={COLORS[i % COLORS.length]} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          {ticks.map((v, k) => (
            <g key={v}>
              <line x1={pad.l} x2={W - pad.r} y1={sy(v)} y2={sy(v)} stroke="var(--line)" strokeOpacity={k === 0 ? 0.9 : 0.5} strokeDasharray={k === 0 ? undefined : "2 4"} strokeWidth={1} />
              <text x={pad.l - 8} y={sy(v) + 4} textAnchor="end" fontSize={11} fill="var(--text-dim)">{tickLabel(v)}</text>
            </g>
          ))}
          <text x={pad.l} y={H - 8} fontSize={11} fill="var(--text-dim)">{formatDate(new Date(x0), tag)}</text>
          <text x={W - pad.r} y={H - 8} fontSize={11} fill="var(--text-dim)" textAnchor="end">{formatDate(new Date(x1), tag)}</text>

          {visible.map((s, i) => {
            if (s.pts.length === 0) return null;
            const line = s.pts.map((p, j) => `${j ? "L" : "M"}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join("");
            const last = s.pts[s.pts.length - 1];
            const color = COLORS[i % COLORS.length];
            return (
              <g key={s.name}>
                {/* Aire dégradée sous la courbe : seulement pour une série seule (pas de superposition). */}
                {series.length === 1 && s.pts.length > 1 && (
                  <path d={`${line}L${sx(last[0]).toFixed(1)},${H - pad.b}L${sx(s.pts[0][0]).toFixed(1)},${H - pad.b}Z`} fill={`url(#${gid}-area-${i})`} />
                )}
                <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {hover == null && <circle cx={sx(last[0])} cy={sy(last[1])} r={4.5} fill={color} stroke="var(--bg-elev)" strokeWidth={2} />}
              </g>
            );
          })}

          {hx != null && (
            <g>
              <line x1={hx} x2={hx} y1={pad.t} y2={H - pad.b} stroke="var(--gold)" strokeOpacity={0.5} strokeDasharray="3 3" />
              {visible.map((s, i) => {
                const v = valueAt(s.pts, hover!);
                return v == null ? null : <circle key={s.name} cx={hx} cy={sy(v)} r={4} fill={COLORS[i % COLORS.length]} stroke="var(--bg-elev)" strokeWidth={2} />;
              })}
            </g>
          )}
          {/* zone de capture du pointeur */}
          <rect x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} fill="transparent" />
        </svg>

        {hover != null && totalPoints > 0 && (
          <div
            className="pointer-events-none absolute top-2 z-10 -translate-x-1/2 rounded-xl border border-gold/30 bg-bg/90 px-3 py-2 text-xs shadow-2xl shadow-black/60 backdrop-blur-md"
            style={{ left: tipLeft }}
          >
            <div className="mb-1 text-dim">{formatDate(new Date(hover), tag)}</div>
            {visible.map((s, i) => {
              const v = valueAt(s.pts, hover);
              return (
                <div key={s.name} className="flex items-center gap-2 whitespace-nowrap">
                  <span className="h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                  {series.length > 1 && <span className="text-dim">{s.name}</span>}
                  <span className="num font-semibold text-ink">{v == null ? "—" : format(v)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <figcaption className="sr-only">{label}</figcaption>
    </figure>
  );
}
