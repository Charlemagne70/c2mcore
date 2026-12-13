"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLocale, useT } from "@/i18n/client";

interface Dot { id: number; top100: number; ageDiffDays: number; prob: number }

const fmtPower = (v: number, tag: string) => (v >= 1e9 ? `${(v / 1e9).toLocaleString(tag, { maximumFractionDigits: 1 })} G` : `${Math.round(v / 1e6)} M`);

/**
 * Nuage de la tranche d'âge : écart d'ouverture (x) et top 100 (y, échelle log).
 * Le royaume étudié est au centre ; la ligne marque son niveau.
 */
export function FieldChart({ me, top100, field, highlight }: { me: number; top100: number; field: Dot[]; highlight: number[] }) {
  const router = useRouter();
  const t = useT();
  const { tag } = useLocale();
  const [hover, setHover] = useState<Dot | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 520 ? 240 : 300, L = 44, R = 10, T = 14, B = 30;
  const narrow = W < 520;
  const vals = [top100, ...field.map((d) => d.top100)];
  const lo = Math.log(Math.min(...vals)) - 0.05, hi = Math.log(Math.max(...vals)) + 0.05;
  const x = (d: number) => L + ((d + 40) / 80) * (W - L - R);
  const y = (v: number) => T + (1 - (Math.log(v) - lo) / (hi - lo)) * (H - T - B);
  const hl = new Set(highlight);
  const ticks: number[] = [];
  for (let e = Math.floor(lo / Math.LN10); e <= Math.ceil(hi / Math.LN10); e++) for (const m of [1, 2, 5]) {
    const v = m * 10 ** e;
    if (Math.log(v) >= lo && Math.log(v) <= hi) ticks.push(v);
  }
  const shown = ticks.length > 6 ? ticks.filter((_, i) => i % 2 === 0) : ticks;

  return (
    <div ref={box} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t("Royaumes ouverts à ±40 jours du #{me}, par top 100", { me })} onMouseLeave={() => setHover(null)}>
        {shown.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="stroke-line-soft" />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" className="fill-dim text-[11px]">{fmtPower(v, tag)}</text>
          </g>
        ))}
        {(narrow ? [-40, 0, 40] : [-40, -20, 0, 20, 40]).map((d) => (
          <text key={d} x={x(d)} y={H - 12} textAnchor={d === -40 ? "start" : d === 40 ? "end" : "middle"} className="fill-dim text-[11px]">{d === 0 ? t("même âge") : t("{sign}{n} j", { sign: d > 0 ? "+" : "−", n: Math.abs(d) })}</text>
        ))}
        <line x1={L} x2={W - R} y1={y(top100)} y2={y(top100)} className="stroke-gold/50" strokeDasharray="4 4" />
        {field.map((d) => (
          <circle
            key={d.id}
            cx={x(d.ageDiffDays)}
            cy={y(d.top100)}
            r={hl.has(d.id) ? 5 : 3.5}
            className={`cursor-pointer transition ${hl.has(d.id) ? "fill-gold/80 stroke-bg" : "fill-dim/45 stroke-bg"} ${hover?.id === d.id ? "fill-ink" : ""}`}
            strokeWidth={1.5}
            onMouseEnter={() => setHover(d)}
            onClick={() => router.push(`/kvk?k=${d.id}#salle`)}
          />
        ))}
        {/* cibles de survol plus grandes que les points */}
        <circle cx={x(0)} cy={y(top100)} r={8} className="fill-gold stroke-bg" strokeWidth={2.5} />
        <text x={x(0) + 12} y={y(top100) + 16} className="fill-gold text-[12px] font-bold">#{me}</text>
      </svg>
      {hover && (
        <div className="pointer-events-none absolute rounded-lg border border-line bg-elev/95 px-3 py-2 text-xs shadow-lg" style={{ left: `${(x(hover.ageDiffDays) / W) * 100}%`, top: `${(y(hover.top100) / H) * 100}%`, transform: "translate(-50%, calc(-100% - 10px))" }}>
          <p className="num font-semibold text-ink">#{hover.id}</p>
          <p className="num text-dim">{t("Top 100 : {v}", { v: fmtPower(hover.top100, tag) })}</p>
          <p className="num text-dim">{t("Ta chance :")} <span className="text-ink">{Math.round(hover.prob * 100)} %</span></p>
        </div>
      )}
      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-dim">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-gold" />{t("Ton royaume")}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-gold/80" />{t("Adversaires les plus probables")}</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-dim/45" />{t("Autres royaumes de la tranche")}</span>
        <span className="flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-gold/60" />{t("Ton niveau (au-dessus = plus fort)")}</span>
        <span>· {t("clique un point pour ouvrir sa salle de guerre")}</span>
      </p>
    </div>
  );
}
