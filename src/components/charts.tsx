import { formatDate, formatPower } from "@/lib/format";
import { getT } from "@/i18n/server";

/**
 * Courbe d'évolution (une série) en SVG pur, rendue côté serveur.
 * Survol : chaque point porte une zone de survol plus large avec <title>.
 */
export async function PowerChart({
  points,
  label,
  height = 240,
}: {
  points: { t: Date; v: number }[];
  label: string;
  height?: number;
}) {
  const { t } = await getT();
  if (points.length < 2) {
    return <p className="text-sm text-dim">{t("Pas encore assez d'historique pour tracer une courbe.")}</p>;
  }
  const W = 1000;
  const H = height;
  const pad = { l: 56, r: 12, t: 12, b: 26 };
  const xs = points.map((p) => p.t.getTime());
  const ys = points.map((p) => p.v);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  const span = yMax - yMin || yMax || 1;
  const lo = Math.max(0, yMin - span * 0.1);
  const hi = yMax + span * 0.1;
  const sx = (t: number) => pad.l + ((t - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const sy = (v: number) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * (H - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? "L" : "M"}${sx(p.t.getTime()).toFixed(1)},${sy(p.v).toFixed(1)}`).join("");
  const ticks = [lo, (lo + hi) / 2, hi];
  const last = points[points.length - 1];

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={label}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={sy(v)} y2={sy(v)} stroke="var(--line)" strokeWidth={1} />
            <text x={pad.l - 8} y={sy(v) + 4} textAnchor="end" fontSize={11} fill="var(--text-dim)">
              {formatPower(v)}
            </text>
          </g>
        ))}
        <text x={pad.l} y={H - 6} fontSize={11} fill="var(--text-dim)">{formatDate(points[0].t)}</text>
        <text x={W - pad.r} y={H - 6} fontSize={11} fill="var(--text-dim)" textAnchor="end">
          {formatDate(last.t)}
        </text>
        <path d={d} fill="none" stroke="var(--series-a)" strokeWidth={2} strokeLinejoin="round" />
        {points.map((p) => (
          <g key={p.t.getTime()} className="group">
            <circle cx={sx(p.t.getTime())} cy={sy(p.v)} r={12} fill="transparent">
              <title>{`${formatDate(p.t)} — ${formatPower(p.v)}`}</title>
            </circle>
            <circle
              cx={sx(p.t.getTime())}
              cy={sy(p.v)}
              r={4}
              fill="var(--series-a)"
              stroke="var(--bg-elev)"
              strokeWidth={2}
              className="pointer-events-none opacity-0 group-hover:opacity-100"
            />
          </g>
        ))}
        <circle cx={sx(last.t.getTime())} cy={sy(last.v)} r={4} fill="var(--series-a)" stroke="var(--bg-elev)" strokeWidth={2} />
      </svg>
      <figcaption className="sr-only">{label}</figcaption>
    </figure>
  );
}

/** Barre de part A / B pour une métrique de comparaison. */
export function ShareBar({ shareA, title }: { shareA: number | null; title: string }) {
  if (shareA === null) return <div className="h-2 rounded-full bg-line" title={title} />;
  const pct = Math.round(shareA * 100);
  return (
    <div className="flex h-2 gap-[2px] overflow-hidden rounded-full" title={title} role="img" aria-label={title}>
      <div className="rounded-l-full bg-series-a" style={{ width: `${pct}%` }} />
      <div className="flex-1 rounded-r-full bg-series-b" />
    </div>
  );
}

/** Jauge de probabilité de victoire KvK. */
export function WinGauge({ probA, labelA, labelB }: { probA: number; labelA: string; labelB: string }) {
  const pa = Math.round(probA * 100);
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="font-semibold">{labelA} <span className="num text-dim">{pa} %</span></span>
        <span className="font-semibold"><span className="num text-dim">{100 - pa} %</span> {labelB}</span>
      </div>
      <div className="flex h-3 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={`${labelA} ${pa} %, ${labelB} ${100 - pa} %`}>
        <div className="bg-series-a" style={{ width: `${pa}%` }} />
        <div className="flex-1 bg-series-b" />
      </div>
    </div>
  );
}
