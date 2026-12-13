"use client";

import { useState } from "react";
import { useLocale, useT } from "@/i18n/client";

interface Group { group: number; minKingdom: number; maxKingdom: number; capOrdinary: number | null; capLeading: number | null }

const fmtWith = (tag: string) => (v: number) => (v >= 1e9 ? `${(v / 1e9).toLocaleString(tag, { maximumFractionDigits: 2 })} G` : `${Math.round(v / 1e6).toLocaleString(tag)} M`);

/** « 620 », « 620M », « 1,2G » ou « 1.2B » → puissance ; un nombre seul est lu en millions. */
export function parsePower(raw: string): number | null {
  const m = raw.trim().replace(/\s/g, "").replace(",", ".").match(/^(\d+(?:\.\d+)?)([mkgb]?)$/i);
  if (!m) return null;
  const v = Number(m[1]);
  const unit = m[2].toLowerCase();
  return v * (unit === "g" || unit === "b" ? 1e9 : unit === "k" ? 1e3 : 1e6);
}

function Line({ ok, children }: { ok: boolean | null; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold ${ok == null ? "bg-elev-2 text-dim" : ok ? "bg-good/15 text-good" : "bg-critical/15 text-critical"}`} aria-hidden>
        {ok == null ? "?" : ok ? "✓" : "✗"}
      </span>
      <span>{children}</span>
    </li>
  );
}

/** Vérifie un transfert : même groupe, puissance sous le plafond (royaume ordinaire ou « leading »). */
export function TransferCheck({ groups, defaultFrom }: { groups: Group[]; defaultFrom: number | null }) {
  const tr = useT();
  const fmt = fmtWith(useLocale().tag);
  const [power, setPower] = useState("");
  const [from, setFrom] = useState(defaultFrom ? String(defaultFrom) : "");
  const [to, setTo] = useState("");
  const p = parsePower(power);
  const f = Number(from) || null;
  const t = Number(to) || null;
  const gOf = (k: number | null) => (k ? groups.find((g) => k >= g.minKingdom && k <= g.maxKingdom) ?? null : null);
  const gf = gOf(f);
  const gt = gOf(t);
  const ready = p != null && gf && gt;
  const same = gf && gt ? gf.group === gt.group : null;
  const input = "num h-10 w-full rounded-lg border border-line bg-bg/70 px-3 text-sm placeholder:text-dim/60 focus:border-gold focus:outline-none";

  return (
    <div className="grid gap-5 md:grid-cols-[1fr_1.1fr]">
      <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-1">
        <label className="text-xs text-dim">{tr("Ta puissance")}
          <input value={power} onChange={(e) => setPower(e.target.value)} placeholder={tr("ex. 620M ou 1,2G")} className={`${input} mt-1`} inputMode="decimal" />
        </label>
        <label className="text-xs text-dim">{tr("Royaume de départ")}
          <input value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, ""))} placeholder={tr("ex. 265")} className={`${input} mt-1`} inputMode="numeric" />
        </label>
        <label className="text-xs text-dim">{tr("Royaume visé")}
          <input value={to} onChange={(e) => setTo(e.target.value.replace(/\D/g, ""))} placeholder={tr("ex. 240")} className={`${input} mt-1`} inputMode="numeric" />
        </label>
      </div>

      <div className="rounded-2xl border border-line-soft bg-bg/30 p-4 text-sm">
        {!ready ? (
          <p className="text-dim">
            {tr("Indique ta puissance et les deux royaumes.")}
            {gf && <> {tr("Depuis #{from}, tu peux viser les royaumes #{min} à #{max} (groupe {group}).", { from: f!, min: gf.minKingdom, max: gf.maxKingdom, group: gf.group })}</>}
            {f && !gf && <> {tr("Le royaume #{id} n'est dans aucun groupe de l'événement en cours.", { id: f })}</>}
          </p>
        ) : (
          <>
            <p className={`text-lg font-bold ${same && gt!.capOrdinary != null && p! <= gt!.capOrdinary ? "text-good" : "text-critical"}`}>
              {same && gt!.capOrdinary != null && p! <= gt!.capOrdinary ? tr("Transfert possible") : tr("Transfert impossible")}
            </p>
            <ul className="mt-3 space-y-2">
              <Line ok={same}>
                {same ? tr("Même groupe de transfert (groupe {group}).", { group: gf!.group }) : tr("Groupes différents : #{from} est dans le groupe {g1}, #{to} dans le groupe {g2}.", { from: f!, g1: gf!.group, to: t!, g2: gt!.group })}
              </Line>
              <Line ok={gt!.capOrdinary == null ? null : p! <= gt!.capOrdinary}>
                {tr("Vers un royaume ordinaire : plafond")} <span className="num text-ink">{gt!.capOrdinary ? fmt(gt!.capOrdinary) : tr("inconnu")}</span>, {tr("toi")} <span className="num text-ink">{fmt(p!)}</span>.
              </Line>
              <Line ok={gt!.capLeading == null ? null : p! <= gt!.capLeading}>
                {tr("Si #{id} est un royaume « leading » : plafond", { id: t! })} <span className="num text-ink">{gt!.capLeading ? fmt(gt!.capLeading) : tr("inconnu")}</span>.
              </Line>
            </ul>
            <p className="mt-3 text-xs text-dim">{tr("Il faut aussi des places libres et l'objet de transfert en jeu ; le statut « leading » est attribué par le jeu au début de l'événement.")}</p>
          </>
        )}
      </div>
    </div>
  );
}
