"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const LIVE_STALE_MS = 10 * 60_000;
const RETRY_MS = 15_000;
const MAX_TRIES = 3;

type State =
  | { kind: "idle" }
  | { kind: "loading"; slow: boolean }
  | { kind: "done" }
  | { kind: "failed"; message: string };

const FAILED: Record<string, string> = {
  no_budget: "Quota de mise à jour du jour atteint : données de la dernière synchro.",
  not_found: "Le jeu ne renvoie plus ce profil : données de la dernière synchro.",
};

/**
 * Barre de mise à jour en direct : à l'ouverture d'une fiche de plus de 10 min,
 * relit le joueur chez la source puis recharge la page avec les données fraîches.
 */
export function LiveRefresh({ id, refreshedAt }: { id: string; refreshedAt: string | null }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "idle" });

  useEffect(() => {
    if (refreshedAt && Date.now() - new Date(refreshedAt).getTime() < LIVE_STALE_MS) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const attempt = async (n: number) => {
      setState({ kind: "loading", slow: n > 1 });
      let outcome = "error";
      let updatedAt: string | null = null;
      try {
        const res = await fetch(`/api/ui/players/${encodeURIComponent(id)}/refresh`, { method: "POST" });
        const body = (await res.json()) as { outcome?: string; refreshedAt?: string | null };
        outcome = body.outcome ?? (res.status === 429 ? "rate_limited" : "error");
        updatedAt = body.refreshedAt ?? null;
      } catch {
        /* réseau : traité comme une erreur */
      }
      if (cancelled) return;
      const changed = !!updatedAt && updatedAt !== refreshedAt;
      if (changed || outcome === "refreshed") {
        router.refresh();
        setState({ kind: "done" });
        timer = setTimeout(() => !cancelled && setState({ kind: "idle" }), 4000);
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
    state.kind === "done" ? "border-good/40 bg-good/10 text-good" : state.kind === "failed" ? "border-gold/40 bg-gold/10 text-gold" : "border-line bg-elev-2/80 text-ink";
  return (
    <div role="status" aria-live="polite" className={`relative overflow-hidden rounded-xl border px-4 py-2 text-sm ${tone}`}>
      <div className="flex items-center gap-2">
        {state.kind === "loading" && <span aria-hidden className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-gold" />}
        {state.kind === "done" && <span aria-hidden>✓</span>}
        {state.kind === "failed" && <span aria-hidden>!</span>}
        <span>
          {state.kind === "loading" && (state.slow ? "Le jeu prépare les données, encore quelques secondes…" : "Mise à jour du profil en cours…")}
          {state.kind === "done" && "Profil mis à jour à l'instant."}
          {state.kind === "failed" && state.message}
        </span>
      </div>
      {state.kind === "loading" && (
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 overflow-hidden bg-line/50">
          <div className="live-refresh-bar h-full w-1/3 rounded-full bg-gold" />
        </div>
      )}
    </div>
  );
}
