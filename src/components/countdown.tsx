"use client";

import { useSyncExternalStore } from "react";

// Une seule horloge partagée par tous les comptes à rebours de la page.
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let tick = 0;
function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!timer) timer = setInterval(() => { tick = Date.now(); listeners.forEach((l) => l()); }, 1000);
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && timer) { clearInterval(timer); timer = null; }
  };
}
const getSnapshot = () => tick || (tick = Date.now());
const getServerSnapshot = () => null;

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Compte à rebours qui défile chaque seconde jusqu'à `to` (ISO). */
export function Countdown({ to, done = "maintenant", compact = false }: { to: string; done?: string; compact?: boolean }) {
  const target = new Date(to).getTime();
  const now = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // Rendu serveur : pas d'heure « maintenant » stable, on affiche la date.
  if (now == null) return <span className="num">{new Date(to).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", timeZone: "UTC" })}</span>;
  const left = target - now;
  if (left <= 0) return <span className="text-good">{done}</span>;
  const { d, h, m, s } = parts(left);
  if (compact) return <span className="num">{d > 0 ? `${d} j ${pad(h)} h` : h > 0 ? `${h} h ${pad(m)} min` : `${m} min ${pad(s)} s`}</span>;
  return (
    <span className="num inline-flex items-baseline gap-1" aria-label={`${d} jours ${h} heures ${m} minutes`}>
      {d > 0 && <><span className="text-2xl font-semibold text-ink">{d}</span><span className="text-xs text-dim">j</span></>}
      <span className="text-2xl font-semibold text-ink">{pad(h)}</span><span className="text-xs text-dim">h</span>
      <span className="text-2xl font-semibold text-ink">{pad(m)}</span><span className="text-xs text-dim">min</span>
      <span className="text-2xl font-semibold text-ink">{pad(s)}</span><span className="text-xs text-dim">s</span>
    </span>
  );
}
