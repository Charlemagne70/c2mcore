"use client";

import { useEffect, useMemo, useState } from "react";
import { allocate, DAY_INFO, DAYS, GROUP_LABEL, ITEMS, MILESTONES, unitPoints, type Day, type Inventory, type PrepItem, type Points } from "@/lib/kvk/prep";

const INV_KEY = "c2m:kvk-inventory";
const PTS_KEY = "c2m:kvk-points";
const fmt = (v: number) => Math.round(v).toLocaleString("fr-FR");
const short = (v: number) => (v >= 1e6 ? `${(v / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} M` : v >= 1e3 ? `${Math.round(v / 1e3)} k` : fmt(v));
const byKey = new Map(ITEMS.map((i) => [i.key, i]));
const GROUPS = Object.keys(GROUP_LABEL) as PrepItem["group"][];

function load(key: string): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

function NumberField({ value, onChange, label, step = 1 }: { value: number | undefined; onChange: (v: number) => void; label: string; step?: number }) {
  return (
    <input
      type="number"
      min={0}
      step={step}
      inputMode="decimal"
      aria-label={label}
      value={value ?? ""}
      placeholder="0"
      onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
      className="num h-9 w-full rounded-lg border border-line bg-bg/70 px-2.5 text-right text-sm placeholder:text-dim/60 focus:border-gold focus:outline-none"
    />
  );
}

/** Équivalent du manque en objets du jour : « ≈ 4 h d'accélérateurs ou 1 or vrai trempé ». */
function hint(d: Day, missing: number) {
  const best = ITEMS.filter((i) => i.days.includes(d) && i.key !== "govGearScore" && i.key !== "charmScore" && (i.group !== "troops" || i.key === "troopT10"))
    .sort((a, b) => unitPoints(b, {}) - unitPoints(a, {}));
  const pick = [best.find((i) => i.perMinuteFromHours) ?? best[1], best[0]].filter((v, i, a) => v && a.indexOf(v) === i);
  const txt = pick.map((i) => {
    const q = missing / unitPoints(i, {});
    return i.perMinuteFromHours ? `${q.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} h d'accélérateurs` : `${Math.ceil(q).toLocaleString("fr-FR")} ${i.label.charAt(0).toLowerCase()}${i.label.slice(1)}`;
  });
  return txt.length ? <> · ≈ {txt.join(" ou ")}</> : null;
}

function planText(result: ReturnType<typeof allocate>) {
  const lines = ["Plan de préparation KvK (C2M Core)"];
  for (const d of DAYS) {
    lines.push(`\nJ${d} ${DAY_INFO[d].name} : ${fmt(result.totals[d])} pts (${result.reached[d]}/3 paliers)`);
    for (const r of [...result.plan[d]].sort((a, b) => b.points - a.points)) {
      const it = byKey.get(r.key)!;
      lines.push(`• ${it.label} : ${it.perMinuteFromHours ? `${r.qty.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} h` : fmt(r.qty)}`);
    }
  }
  lines.push(`\nTotal : ${fmt(result.grandTotal)} pts`);
  return lines.join("\n");
}

export function PrepSimulator() {
  const [inv, setInv] = useState<Inventory>({});
  const [pts, setPts] = useState<Points>({});
  const [ready, setReady] = useState(false);
  const [editPoints, setEditPoints] = useState(false);
  const [open, setOpen] = useState<PrepItem["group"]>("speedups");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Lecture du navigateur après le rendu serveur
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInv(load(INV_KEY));
    setPts(load(PTS_KEY));
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(INV_KEY, JSON.stringify(inv));
      localStorage.setItem(PTS_KEY, JSON.stringify(pts));
    } catch {
      /* navigation privée */
    }
  }, [inv, pts, ready]);

  const result = useMemo(() => allocate(inv, pts), [inv, pts]);
  const filled = ITEMS.filter((i) => (inv[i.key] ?? 0) > 0).length;
  const maxScale = Math.max(...DAYS.map((d) => Math.max(MILESTONES[d][2], result.totals[d]))) * 1.05;
  const custom = Object.keys(pts).length;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      {/* Inventaire */}
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Ton inventaire</h3>
          <div className="flex gap-2 text-xs">
            <button type="button" onClick={() => setEditPoints((v) => !v)} className={`rounded-lg border px-2.5 py-1.5 ${editPoints ? "border-gold text-gold" : "border-line text-dim hover:text-ink"}`}>
              {editPoints ? "✓ " : ""}Modifier le barème
            </button>
            {(filled > 0 || custom > 0) && (
              <button type="button" onClick={() => { if (confirm("Tout remettre à zéro ?")) { setInv({}); setPts({}); } }} className="rounded-lg border border-line px-2.5 py-1.5 text-dim hover:border-critical hover:text-critical">
                Réinitialiser
              </button>
            )}
          </div>
        </div>
        <p className="mt-1 text-xs text-dim">Enregistré dans ce navigateur. Les accélérateurs se saisissent en heures (1 j = 24 h).</p>

        <div className="mt-4 space-y-2">
          {GROUPS.map((g) => {
            const items = ITEMS.filter((i) => i.group === g);
            const count = items.filter((i) => (inv[i.key] ?? 0) > 0).length;
            const isOpen = open === g;
            return (
              <div key={g} className="rounded-xl border border-line-soft bg-bg/30">
                <button type="button" onClick={() => setOpen(isOpen ? ("" as PrepItem["group"]) : g)} aria-expanded={isOpen} className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm">
                  <span className="font-medium">{GROUP_LABEL[g]}</span>
                  <span className="flex items-center gap-2 text-xs text-dim">
                    {count > 0 && <span className="rounded-full bg-gold/15 px-2 py-0.5 text-gold">{count} saisi{count > 1 ? "s" : ""}</span>}
                    <span className={`transition ${isOpen ? "rotate-180" : ""}`}>▾</span>
                  </span>
                </button>
                {isOpen && (
                  <div className="space-y-2 border-t border-line-soft px-3.5 py-3">
                    {items.map((i) => (
                      <div key={i.key} className={`grid items-center gap-2 ${editPoints ? "grid-cols-[1fr_5.5rem_5rem]" : "grid-cols-[1fr_6.5rem]"}`}>
                        <div className="min-w-0">
                          <p className="truncate text-sm" title={i.en}>{i.label}</p>
                          <p className="text-[11px] text-dim">
                            {short(unitPoints(i, pts))} pts / {i.perMinuteFromHours ? "heure" : i.unit.replace(/s$/, "")} · J{i.days.join(", J")}
                            {i.estimate && pts[i.key] == null && <span className="ml-1 text-gold/80" title="Valeur déduite, à vérifier en jeu">· indicatif</span>}
                          </p>
                        </div>
                        <NumberField label={`${i.label} (${i.unit})`} value={inv[i.key]} step={i.perMinuteFromHours ? 0.5 : 1} onChange={(v) => setInv((s) => ({ ...s, [i.key]: v }))} />
                        {editPoints && (
                          <NumberField
                            label={`Points par ${i.perMinuteFromHours ? "minute" : "unité"} : ${i.label}`}
                            value={pts[i.key] ?? i.points}
                            step={0.5}
                            onChange={(v) => setPts((s) => {
                              const next = { ...s };
                              if (v === i.points) delete next[i.key];
                              else next[i.key] = v;
                              return next;
                            })}
                          />
                        )}
                      </div>
                    ))}
                    {editPoints && <p className="text-[11px] text-dim">2ᵉ colonne : points par {g === "speedups" ? "minute" : "unité"}, si ton jeu affiche une autre valeur.</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Résultat */}
      <div className="space-y-4">
        <div className="panel p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-dim">Total sur les 5 jours</p>
              <p className="num gold-text text-4xl font-black">{fmt(result.grandTotal)}</p>
            </div>
            <p className="text-sm text-dim">
              Paliers franchis : <span className="num font-semibold text-ink">{DAYS.reduce((s, d) => s + result.reached[d], 0)}</span> / 15
            </p>
          </div>

          <div className="mt-5 space-y-3.5" role="table" aria-label="Points par jour et paliers">
            {DAYS.map((d) => {
              const total = result.totals[d];
              const next = MILESTONES[d].find((m) => total < m);
              return (
                <div key={d} role="row">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span role="cell"><span className="font-semibold text-gold">J{d}</span> <span className="text-ink">{DAY_INFO[d].name}</span></span>
                    <span role="cell" className="num text-ink">{fmt(total)}</span>
                  </div>
                  <div className="relative mt-1.5 h-3 rounded-full bg-elev-2">
                    <div className="h-full rounded-full bg-gradient-to-r from-gold/60 to-gold transition-[width] duration-500" style={{ width: `${(Math.min(total, maxScale) / maxScale) * 100}%` }} />
                    {MILESTONES[d].map((m, idx) => (
                      <span key={m} className={`absolute top-1/2 h-5 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-bg ${total >= m ? "bg-good" : "bg-dim/70"}`} style={{ left: `${(m / maxScale) * 100}%` }} title={`Palier ${idx + 1} : ${fmt(m)}`} />
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] text-dim">
                    {result.reached[d] === 3 ? <span className="text-good">✓ 3 paliers sur 3</span> : <>Palier {result.reached[d] + 1} à {short(next!)} · il manque <span className="num text-ink">{short(next! - total)}</span>{hint(d, next! - total)}</>}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Ton plan, jour par jour</h3>
            {filled > 0 && (
              <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(planText(result)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* presse-papiers refusé */ } }} className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-dim hover:border-gold hover:text-gold">
                {copied ? "✓ Copié" : "Copier le plan"}
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-dim">Les objets valables plusieurs jours sont répartis pour franchir le plus de paliers possible ; le surplus va au jour le moins rempli.</p>
          {filled === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-dim">Saisis ton inventaire pour voir quoi utiliser chaque jour.</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {DAYS.map((d) => (
                <div key={d} className="rounded-xl border border-line-soft bg-bg/30 p-3">
                  <p className="text-sm"><span className="font-semibold text-gold">Jour {d}</span> <span className="text-dim">· {DAY_INFO[d].name}</span></p>
                  {result.plan[d].length === 0 ? (
                    <p className="mt-2 text-xs text-dim">Rien à utiliser ce jour-là.</p>
                  ) : (
                    <ul className="mt-2 space-y-1 text-xs">
                      {[...result.plan[d]].sort((a, b) => b.points - a.points).map((r) => {
                        const it = byKey.get(r.key)!;
                        return (
                          <li key={r.key} className="flex justify-between gap-2">
                            <span className="min-w-0 truncate text-ink">{it.label}</span>
                            <span className="num shrink-0 text-dim">{it.perMinuteFromHours ? `${r.qty.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} h` : fmt(r.qty)} · <span className="text-ink">{short(r.points)}</span></span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

