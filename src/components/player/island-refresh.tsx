"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useT } from "@/i18n/client";

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

/**
 * Relit l'île (ou une autre partie de la fiche, selon `path`) si elle a plus de 24 h, seulement quand l'onglet
 * « Île » est ouvert (pas de requête pour les visiteurs qui ne le regardent pas).
 */
export function IslandRefresh({ id, stale, tab = "ile", path = "island", label }: {
  id: string;
  stale: boolean;
  tab?: string;
  /** Route de relecture sous /api/ui/players/[id]/ (renvoie { fetched }). */
  path?: string;
  label?: string;
}) {
  const router = useRouter();
  const t = useT();
  const open = useSyncExternalStore(subscribe, () => window.location.hash.slice(1) === tab, () => false);
  const [busy, setBusy] = useState(false);
  const done = useRef(false);
  useEffect(() => {
    if (!stale || !open || done.current) return;
    done.current = true;
    setBusy(true);
    fetch(`/api/ui/players/${encodeURIComponent(id)}/${path}`, { method: "POST" })
      .then((r) => r.json() as Promise<{ fetched?: boolean }>)
      .then((b) => {
        if (b.fetched) router.refresh();
      })
      .catch(() => {})
      .finally(() => setBusy(false));
  }, [id, stale, open, router, path]);
  if (!busy) return null;
  return (
    <p role="status" className="mb-3 flex items-center gap-2 text-xs text-dim">
      <span aria-hidden className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-gold/30 border-t-gold" />
      {label ?? t("Relevé de l'île en cours…")}
    </p>
  );
}
