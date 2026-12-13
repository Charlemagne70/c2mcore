"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

/**
 * Relit l'île d'une fiche si elle a plus de 24 h, seulement quand l'onglet
 * « Île » est ouvert (pas de requête pour les visiteurs qui ne le regardent pas).
 */
export function IslandRefresh({ id, stale, tab = "ile" }: { id: string; stale: boolean; tab?: string }) {
  const router = useRouter();
  const open = useSyncExternalStore(subscribe, () => window.location.hash.slice(1) === tab, () => false);
  const [busy, setBusy] = useState(false);
  const done = useRef(false);
  useEffect(() => {
    if (!stale || !open || done.current) return;
    done.current = true;
    setBusy(true);
    fetch(`/api/ui/players/${encodeURIComponent(id)}/island`, { method: "POST" })
      .then((r) => r.json() as Promise<{ fetched?: boolean }>)
      .then((b) => {
        if (b.fetched) router.refresh();
      })
      .catch(() => {})
      .finally(() => setBusy(false));
  }, [id, stale, open, router]);
  if (!busy) return null;
  return (
    <p role="status" className="mb-3 flex items-center gap-2 text-xs text-dim">
      <span aria-hidden className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-gold/30 border-t-gold" />
      Relevé de l&apos;île en cours…
    </p>
  );
}
