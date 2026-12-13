"use client";

import { useState } from "react";

interface Group { group: number; minKingdom: number; maxKingdom: number; capOrdinary: number | null; capLeading: number | null }

const fmt = (v: number) => (v >= 1e9 ? `${(v / 1e9).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} G` : `${Math.round(v / 1e6).toLocaleString("fr-FR")} M`);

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
        <label className="text-xs text-dim">Ta puissance
          <input value={power} onChange={(e) => setPower(e.target.value)} placeholder="ex. 620M ou 1,2G" className={`${input} mt-1`} inputMode="decimal" />
        </label>
        <label className="text-xs text-dim">Royaume de départ
          <input value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, ""))} placeholder="ex. 265" className={`${input} mt-1`} inputMode="numeric" />
        </label>
        <label className="text-xs text-dim">Royaume visé
          <input value={to} onChange={(e) => setTo(e.target.value.replace(/\D/g, ""))} placeholder="ex. 240" className={`${input} mt-1`} inputMode="numeric" />
        </label>
      </div>

      <div className="rounded-2xl border border-line-soft bg-bg/30 p-4 text-sm">
        {!ready ? (
          <p className="text-dim">
            Indique ta puissance et les deux royaumes.
            {gf && <> Depuis #{f}, tu peux viser les royaumes <span className="num text-ink">#{gf.minKingdom} à #{gf.maxKingdom}</span> (groupe {gf.group}).</>}
            {f && !gf && <> Le royaume #{f} n&apos;est dans aucun groupe de l&apos;événement en cours.</>}
          </p>
        ) : (
          <>
            <p className={`text-lg font-bold ${same && gt!.capOrdinary != null && p! <= gt!.capOrdinary ? "text-good" : "text-critical"}`}>
              {same && gt!.capOrdinary != null && p! <= gt!.capOrdinary ? "Transfert possible" : "Transfert impossible"}
            </p>
            <ul className="mt-3 space-y-2">
              <Line ok={same}>
                {same ? <>Même groupe de transfert (groupe {gf!.group}).</> : <>Groupes différents : #{f} est dans le groupe {gf!.group}, #{t} dans le groupe {gt!.group}.</>}
              </Line>
              <Line ok={gt!.capOrdinary == null ? null : p! <= gt!.capOrdinary}>
                Vers un royaume ordinaire : plafond <span className="num text-ink">{gt!.capOrdinary ? fmt(gt!.capOrdinary) : "inconnu"}</span>, toi <span className="num text-ink">{fmt(p!)}</span>.
              </Line>
              <Line ok={gt!.capLeading == null ? null : p! <= gt!.capLeading}>
                Si #{t} est un royaume « leading » : plafond <span className="num text-ink">{gt!.capLeading ? fmt(gt!.capLeading) : "inconnu"}</span>.
              </Line>
            </ul>
            <p className="mt-3 text-xs text-dim">Il faut aussi des places libres et l&apos;objet de transfert en jeu ; le statut « leading » est attribué par le jeu au début de l&apos;événement.</p>
          </>
        )}
      </div>
    </div>
  );
}
