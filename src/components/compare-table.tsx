import { ShareBar } from "@/components/charts";
import { formatPower } from "@/lib/format";
import type { MetricRow } from "@/lib/compare";
import { getT } from "@/i18n/server";

export function CompareTable({ rows, nameA, nameB, format }: {
  rows: MetricRow[];
  nameA: string;
  nameB: string;
  /** Mise en forme d'une valeur (par défaut : puissance abrégée). */
  format?: (v: number | null, key: string) => string;
}) {
  const fmt = (v: number | null, key: string) => (format ? format(v, key) : formatPower(v));
  return (
    <div>
      <div className="mb-3 flex justify-between text-sm font-semibold">
        <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-series-a" />{nameA}</span>
        <span className="flex items-center gap-2">{nameB}<span className="h-3 w-3 rounded-sm bg-series-b" /></span>
      </div>
      <div className="divide-y divide-line/70">
        {rows.map((r) => (
          <div key={r.key} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2.5 text-sm">
            <span className={`num text-right ${r.leader === "a" ? "font-semibold text-ink" : "text-dim"}`}>
              {r.leader === "a" && <span className="mr-1 text-gold">▲</span>}{fmt(r.a, r.key)}
            </span>
            <div className="w-40 text-center sm:w-56">
              <div className="mb-1 text-xs uppercase tracking-wider text-dim">{r.label}</div>
              <ShareBar shareA={r.shareA} title={`${r.label} : ${nameA} ${fmt(r.a, r.key)} / ${nameB} ${fmt(r.b, r.key)}`} />
            </div>
            <span className={`num ${r.leader === "b" ? "font-semibold text-ink" : "text-dim"}`}>
              {fmt(r.b, r.key)}{r.leader === "b" && <span className="ml-1 text-gold">▲</span>}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export async function PairForm({ action, a, b, placeholder }: { action: string; a?: string; b?: string; placeholder: string }) {
  const { t } = await getT();
  const input = "h-10 w-full rounded-xl border border-line bg-bg/70 px-3 placeholder:text-dim focus:border-gold focus:outline-none";
  return (
    <form action={action} className="grid gap-2 sm:grid-cols-[1fr_auto_1fr_auto] sm:items-center">
      <input name="a" defaultValue={a} placeholder={`${placeholder} A`} aria-label={`${placeholder} A`} className={`${input} border-l-4 border-l-series-a`} />
      <span className="text-center text-dim">vs</span>
      <input name="b" defaultValue={b} placeholder={`${placeholder} B`} aria-label={`${placeholder} B`} className={`${input} border-l-4 border-l-series-b`} />
      <button className="h-10 rounded-xl bg-gold px-5 font-semibold text-bg">{t("Comparer")}</button>
    </form>
  );
}
