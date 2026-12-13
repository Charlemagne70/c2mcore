"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const LIVE_STALE_MS = 60 * 60_000; // même délai que le serveur (refresh.ts)
const RETRY_MS = 15_000;
const MAX_TRIES = 3;

type State =
  | { kind: "idle" }
  | { kind: "loading"; slow: boolean; startedAt: number }
  | { kind: "done"; gear: Gear | null }
  | { kind: "failed"; message: string };

type Status = "ok" | "hidden" | "unavailable";
interface Gear {
  status: Status;
  heroes: number;
  equipped: number;
  fetched: boolean;
  gov?: { status: Status; pieces: number; charms: number };
}

const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? "s" : ""}`;

/** Ce que la barre dit de l'équipement du chef (gouverneur), vérifié après la mise à jour. */
function gearNote(g: Gear | null): string | null {
  const gov = g?.gov;
  if (!gov) return null;
  if (gov.status === "ok") return `équipement du chef à jour : ${plural(gov.pieces, "pièce")}, ${plural(gov.charms, "talisman")}`;
  if (gov.status === "hidden") return "équipement du chef masqué par le joueur";
  return "équipement du chef indisponible pour le moment";
}
const gearOk = (g: Gear | null) => !g?.gov || g.gov.status === "ok";

const FAILED: Record<string, string> = {
  no_budget: "Quota de mise à jour du jour atteint : données de la dernière synchro.",
  not_found: "Le jeu ne renvoie plus ce profil : données de la dernière synchro.",
};

/**
 * Barre de mise à jour en direct : à l'ouverture d'une fiche de plus d'1 h,
 * relit le joueur chez la source puis recharge la page avec les données fraîches.
 */
export function LiveRefresh({ id, refreshedAt }: { id: string; refreshedAt: string | null }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "idle" });
  const [pct, setPct] = useState(0);
  const started = useRef(0);

  // La source ne donne pas d'avancement : estimation d'après la durée habituelle
  // (~2-3 s), qui ralentit en approchant de 95 % et ne passe à 100 % qu'à la fin.
  useEffect(() => {
    if (state.kind !== "loading") return;
    const timer = setInterval(() => {
      const t = (Date.now() - state.startedAt) / 1000;
      setPct(Math.min(95, Math.round(95 * (1 - Math.exp(-t / 3)))));
    }, 100);
    return () => clearInterval(timer);
  }, [state]);

  useEffect(() => {
    if (refreshedAt && Date.now() - new Date(refreshedAt).getTime() < LIVE_STALE_MS) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const attempt = async (n: number) => {
      if (n === 1) started.current = Date.now();
      setState({ kind: "loading", slow: n > 1, startedAt: started.current });
      let outcome = "error";
      let updatedAt: string | null = null;
      let gear: Gear | null = null;
      try {
        const res = await fetch(`/api/ui/players/${encodeURIComponent(id)}/refresh`, { method: "POST" });
        const body = (await res.json()) as { outcome?: string; refreshedAt?: string | null; gear?: Gear | null };
        outcome = body.outcome ?? (res.status === 429 ? "rate_limited" : "error");
        updatedAt = body.refreshedAt ?? null;
        gear = body.gear ?? null;
      } catch {
        /* réseau : traité comme une erreur */
      }
      if (cancelled) return;
      const changed = !!updatedAt && updatedAt !== refreshedAt;
      if (changed || outcome === "refreshed" || gear?.fetched) {
        router.refresh();
        setPct(100);
        setState({ kind: "done", gear });
        timer = setTimeout(() => !cancelled && setState({ kind: "idle" }), gearOk(gear) ? 5000 : 8000);
      } else if (outcome === "pending" && n < MAX_TRIES) {
        timer = setTimeout(() => void attempt(n + 1), RETRY_MS);
      } else if (outcome === "fresh") {
        setState({ kind: "idle" });
      } else {
        setState({ kind: "failed", message: FAILED[outcome] ?? "La mise à jour n'a pas abouti : données de la dernière synchro." });
        timer = setTimeout(() => !cancelled && setState({ kind: "idle" }), 8000);
      }
    };
    void attempt(1);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // Une seule mise à jour par fiche ouverte ; refreshedAt change après router.refresh().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (state.kind === "idle") return null;
  const tone =
    state.kind === "done" && !gearOk(state.gear)
      ? "border-gold/40 bg-gold/10 text-gold"
      : state.kind === "done" ? "border-good/40 bg-good/10 text-good" : state.kind === "failed" ? "border-gold/40 bg-gold/10 text-gold" : "border-line bg-elev-2/80 text-ink";
  return (
    <div role="status" aria-live="polite" className={`relative overflow-hidden rounded-xl border px-4 py-2 text-sm ${tone}`}>
      <div className="flex items-center gap-2">
        {state.kind === "loading" && <span aria-hidden className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-gold" />}
        {state.kind === "done" && <span aria-hidden>✓</span>}
        {state.kind === "failed" && <span aria-hidden>!</span>}
        <span>
          {state.kind === "loading" && (state.slow ? "Le jeu prépare les données, encore quelques secondes…" : "Mise à jour du profil en cours…")}
          {state.kind === "done" && (gearNote(state.gear) ? `Profil mis à jour · ${gearNote(state.gear)}.` : "Profil mis à jour à l'instant.")}
          {state.kind === "failed" && state.message}
          {(state.kind === "loading" || state.kind === "done") && <b aria-hidden className="num ml-2">{pct} %</b>}
        </span>
      </div>
      {(state.kind === "loading" || state.kind === "done") && (
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-line/50">
          <div
            className={`h-full rounded-full transition-[width] duration-200 ease-out ${state.kind === "done" ? "bg-good" : "bg-gold"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}
