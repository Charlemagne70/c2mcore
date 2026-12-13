"use client";

import { useEffect, useState } from "react";
import { Card, Empty, td, th, trow } from "@/components/ui";
import { formatCount } from "@/lib/format";
import { STAT_FR, STATS, TROOP_FR, TROOP_TYPES, type SimCatalog, type SimInput, type SimResult, type SimSide, type TroopType } from "@/lib/battle-sim";

type Bonus = NonNullable<SimSide["bonus"]>;
const emptyBonus = (): Bonus => ({
  infantry: { attack: 0, defense: 0, lethality: 0, health: 0 },
  cavalry: { attack: 0, defense: 0, lethality: 0, health: 0 },
  archer: { attack: 0, defense: 0, lethality: 0, health: 0 },
});
const defaultSide = (tg: number, counts: [number, number, number]): SimSide => ({
  troops: TROOP_TYPES.map((type, i) => ({ type, tier: 10, tg, count: counts[i] })),
  heroes: [],
  bonus: null,
});

const ERRORS: Record<string, string> = {
  rate_limited: "Trop de simulations d'affilée : attends une minute.",
  busy: "Le simulateur est très demandé : réessaie dans un instant.",
  unavailable: "Simulateur indisponible pour le moment.",
  invalid: "Saisie invalide.",
};

const pct = (v: number) => `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

/** Simulateur de combat : deux armées (troupes, héros, bonus) et 100 combats simulés. */
export function BattleSimulator() {
  const [catalog, setCatalog] = useState<SimCatalog | null>(null);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [battle, setBattle] = useState("city");
  const [attacker, setAttacker] = useState<SimSide>(defaultSide(3, [200_000, 100_000, 200_000]));
  const [defender, setDefender] = useState<SimSide>(defaultSide(2, [250_000, 0, 250_000]));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SimResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/ui/battle-sim/catalog")
      .then((r) => r.json() as Promise<{ ok?: boolean; catalog?: SimCatalog }>)
      .then((b) => (b.ok && b.catalog ? setCatalog(b.catalog) : setCatalogFailed(true)))
      .catch(() => setCatalogFailed(true));
  }, []);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const input: SimInput = { battle, attacker, defender };
      const res = await fetch("/api/ui/battle-sim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
      const b = (await res.json()) as { ok?: boolean; result?: SimResult; error?: string; message?: string };
      if (b.ok && b.result) setResult(b.result);
      else setError(b.message ?? ERRORS[b.error ?? (res.status === 429 ? "rate_limited" : "unavailable")] ?? ERRORS.unavailable);
    } catch {
      setError(ERRORS.unavailable);
    } finally {
      setBusy(false);
    }
  };

  if (catalogFailed) return <Empty>Simulateur indisponible pour le moment.</Empty>;
  if (!catalog) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-dim">
        <span aria-hidden className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-gold/30 border-t-gold" />
        Chargement des héros et des types de combat…
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-[16rem] flex-1 flex-col gap-1 text-xs text-dim">
            Type de combat
            <select value={battle} onChange={(e) => setBattle(e.target.value)} className="rounded-lg border border-line bg-elev px-3 py-2 text-sm text-ink">
              {catalog.battles.map((b) => (
                <option key={b.key} value={b.key}>{b.label}{b.rally ? " (ralliement)" : ""}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              setAttacker(defender);
              setDefender(attacker);
              setResult(null);
            }}
            className="rounded-lg border border-line px-3.5 py-2 text-sm text-ink hover:border-gold"
          >
            ⇄ Échanger les camps
          </button>
          <button type="button" onClick={run} disabled={busy} className="btn-gold rounded-lg px-5 py-2 text-sm disabled:opacity-60">
            {busy ? "Simulation…" : "⚔️ Simuler 100 combats"}
          </button>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <SideForm title="Attaquant" tone="text-gold" side={attacker} onChange={setAttacker} catalog={catalog} />
        <SideForm title="Défenseur" tone="text-series-b" side={defender} onChange={setDefender} catalog={catalog} />
      </div>

      {error && <p role="alert" className="rounded-xl border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold">{error}</p>}
      {result && <ResultView r={result} />}
    </div>
  );
}

function num(v: string, max: number) {
  const n = Math.round(Number(v.replace(/[\s  ]/g, "")));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
}

function SideForm({ title, tone, side, onChange, catalog }: { title: string; tone: string; side: SimSide; onChange: (s: SimSide) => void; catalog: SimCatalog }) {
  const total = side.troops.reduce((s, t) => s + t.count, 0);
  const setTroop = (type: TroopType, patch: Partial<SimSide["troops"][number]>) =>
    onChange({ ...side, troops: side.troops.map((t) => (t.type === type ? { ...t, ...patch } : t)) });
  const setHero = (i: number, name: string) => {
    const heroes = [...side.heroes];
    heroes[i] = name;
    onChange({ ...side, heroes: heroes.filter((h, j) => h && heroes.indexOf(h) === j) });
  };
  const tiers = Array.from({ length: catalog.tiers.max - catalog.tiers.min + 1 }, (_, i) => catalog.tiers.min + i);
  const tgs = Array.from({ length: catalog.tg.max - catalog.tg.min + 1 }, (_, i) => catalog.tg.min + i);
  const input = "rounded-lg border border-line bg-elev px-2 py-1.5 text-sm text-ink";

  return (
    <Card title={<span className={tone}>{title}</span>} action={<span className="num text-xs text-dim">{formatCount(total)} troupes</span>}>
      <div className="space-y-5">
        <div className="space-y-2">
          {side.troops.map((t) => (
            <div key={t.type} className="grid grid-cols-[6.5rem_4.5rem_4.5rem_1fr] items-center gap-2">
              <span className="text-sm font-semibold text-ink">{TROOP_FR[t.type]}</span>
              <select aria-label={`Palier ${TROOP_FR[t.type]}`} value={t.tier} onChange={(e) => setTroop(t.type, { tier: Number(e.target.value) })} className={input}>
                {tiers.map((x) => <option key={x} value={x}>T{x}</option>)}
              </select>
              <select aria-label={`Or véritable ${TROOP_FR[t.type]}`} value={t.tg} onChange={(e) => setTroop(t.type, { tg: Number(e.target.value) })} className={input}>
                {tgs.map((x) => <option key={x} value={x}>TG{x}</option>)}
              </select>
              <input
                aria-label={`Nombre ${TROOP_FR[t.type]}`}
                inputMode="numeric"
                value={t.count ? t.count.toLocaleString("fr-FR") : ""}
                placeholder="0"
                onChange={(e) => setTroop(t.type, { count: num(e.target.value, 50_000_000) })}
                className={`${input} num text-right`}
              />
            </div>
          ))}
        </div>

        <div>
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-dim">Héros (jusqu&apos;à 3)</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <select key={i} aria-label={`Héros ${i + 1}`} value={side.heroes[i] ?? ""} onChange={(e) => setHero(i, e.target.value)} className={input}>
                <option value="">— aucun —</option>
                {TROOP_TYPES.map((type) => (
                  <optgroup key={type} label={TROOP_FR[type]}>
                    {catalog.heroes
                      .filter((h) => h.troop === type)
                      .map((h) => (
                        <option key={h.name} value={h.name} disabled={side.heroes.includes(h.name) && side.heroes[i] !== h.name}>
                          {h.name}{h.generation ? ` · G${h.generation}` : ""}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            ))}
          </div>
        </div>

        <div>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={side.bonus != null} onChange={(e) => onChange({ ...side, bonus: e.target.checked ? emptyBonus() : null })} />
            Bonus du compte (%, écran « Bonus » du jeu)
          </label>
          {side.bonus && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className={th} />
                    {STATS.map((s) => <th key={s} className={`${th} text-right`}>{STAT_FR[s]}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {TROOP_TYPES.map((type) => (
                    <tr key={type}>
                      <td className="py-1 pr-2 text-xs font-semibold text-dim">{TROOP_FR[type]}</td>
                      {STATS.map((s) => (
                        <td key={s} className="py-1 pl-1">
                          <input
                            aria-label={`${STAT_FR[s]} ${TROOP_FR[type]} (%)`}
                            inputMode="decimal"
                            value={side.bonus![type][s] || ""}
                            placeholder="0"
                            onChange={(e) =>
                              onChange({ ...side, bonus: { ...side.bonus!, [type]: { ...side.bonus![type], [s]: Math.min(10_000, Math.max(0, Number(e.target.value.replace(",", ".")) || 0)) } } })
                            }
                            className={`${input} num w-full min-w-[4.5rem] text-right`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

function ResultView({ r }: { r: SimResult }) {
  const verdict =
    r.winner === "attacker" ? "L'attaquant l'emporte" : r.winner === "defender" ? "Le défenseur tient" : r.winner === "draw" ? "Match nul" : "Issue incertaine";
  return (
    <Card title="Résultat" action={<span className="text-xs text-dim">{r.runs} combats simulés</span>}>
      <div className="space-y-5">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-lg font-bold text-ink">{verdict}</span>
            <span className="text-xs text-dim">
              {r.rounds.median != null && <>≈ {r.rounds.median} rounds{r.rounds.min != null && r.rounds.max != null && r.rounds.min !== r.rounds.max && <> ({r.rounds.min} à {r.rounds.max})</>}</>}
            </span>
          </div>
          <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-line/60" role="img" aria-label={`Attaquant ${pct(r.chance.attacker)}, défenseur ${pct(r.chance.defender)}`}>
            {r.chance.attacker > 0 && <span className="h-full bg-gold" style={{ width: `${r.chance.attacker}%` }} />}
            {r.chance.draw > 0 && <span className="h-full bg-dim/60" style={{ width: `${r.chance.draw}%` }} />}
            {r.chance.defender > 0 && <span className="h-full flex-1 bg-series-b" />}
          </div>
          <div className="mt-1.5 flex justify-between text-sm">
            <span className="text-gold">Attaquant {pct(r.chance.attacker)}</span>
            {r.chance.draw > 0 && <span className="text-dim">Nul {pct(r.chance.draw)}</span>}
            <span className="text-series-b">Défenseur {pct(r.chance.defender)}</span>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <SideResultView title="Attaquant" tone="text-gold" s={r.attacker} />
          <SideResultView title="Défenseur" tone="text-series-b" s={r.defender} />
        </div>

        {r.notes.length > 0 && (
          <details className="text-xs text-dim">
            <summary className="cursor-pointer text-ink/80">Remarques du modèle ({r.notes.length})</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>
          </details>
        )}
        <p className="text-[11px] text-dim">
          Combat le plus probable, sur 100 combats simulés. Sans bonus du compte ni étoiles des héros, le résultat reste indicatif.
        </p>
      </div>
    </Card>
  );
}

function SideResultView({ title, tone, s }: { title: string; tone: string; s: SimResult["attacker"] }) {
  const lostPct = s.troops ? (s.lost / s.troops) * 100 : 0;
  return (
    <div>
      <h3 className={`mb-2 text-sm font-semibold ${tone}`}>
        {title} · perd {formatCount(s.lost)} sur {formatCount(s.troops)} ({pct(lostPct)})
      </h3>
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th className={th}>Troupe</th>
            <th className={`${th} text-right`}>Pertes</th>
            <th className={`${th} text-right`}>Restantes</th>
            <th className={`${th} text-right`}>Éliminées</th>
          </tr>
        </thead>
        <tbody>
          {s.byType.map((t) => (
            <tr key={t.type} className={trow}>
              <td className={td}>{TROOP_FR[t.type]}</td>
              <td className={`${td} num text-right`}>{formatCount(t.lost)}</td>
              <td className={`${td} num text-right`}>{formatCount(t.survivors)}</td>
              <td className={`${td} num text-right`}>{formatCount(t.kills)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-dim">
        {s.severe != null && <>Blessés graves {formatCount(s.severe)} · </>}
        {s.minor != null && <>légers {formatCount(s.minor)}</>}
        {s.lostRange && s.lostRange.p10 !== s.lostRange.p90 && (
          <> · pertes entre {formatCount(s.lostRange.p10)} et {formatCount(s.lostRange.p90)} dans 8 combats sur 10</>
        )}
      </p>
    </div>
  );
}
