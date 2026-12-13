"use client";

import { useSyncExternalStore } from "react";
import { useLocale, useT } from "@/i18n/client";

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
export function Countdown({ to, done, compact = false }: { to: string; done?: string; compact?: boolean }) {
  const t = useT();
  const { tag } = useLocale();
  const target = new Date(to).getTime();
  const now = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // Rendu serveur : pas d'heure « maintenant » stable, on affiche la date.
  if (now == null) return <span className="num">{new Date(to).toLocaleDateString(tag, { day: "2-digit", month: "short", timeZone: "UTC" })}</span>;
  const left = target - now;
  if (left <= 0) return <span className="text-good">{done ?? t("maintenant")}</span>;
  const { d, h, m, s } = parts(left);
  if (compact) return <span className="num">{d > 0 ? t("{d} j {h} h", { d, h: pad(h) }) : h > 0 ? t("{h} h {m} min", { h, m: pad(m) }) : t("{m} min {s} s", { m, s: pad(s) })}</span>;
  const cell = (v: string, u: string) => (
    <span className="flex flex-col items-center">
      <span className="min-w-[2.6rem] rounded-lg border border-gold/20 bg-gradient-to-b from-[#1b2742] to-[#0d1426] px-1.5 py-1 text-center text-2xl font-bold leading-none text-gold-hi shadow-[inset_0_1px_0_#ffffff12,0_6px_16px_-8px_#000]">{v}</span>
      <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-dim">{u}</span>
    </span>
  );
  return (
    <span className="num inline-flex items-start gap-1.5" aria-label={t("{d} jours {h} heures {m} minutes", { d, h, m })}>
      {d > 0 && cell(String(d), d > 1 ? t("jours") : t("jour"))}
      {cell(pad(h), t("h"))}
      {cell(pad(m), t("min"))}
      {cell(pad(s), t("s"))}
    </span>
  );
}
