"use client";

import { useEffect, useRef } from "react";

/**
 * Nombre qui « compte » jusqu'à sa valeur à l'affichage. Le rendu serveur
 * montre déjà la valeur finale : sans JavaScript (ou mouvement réduit), rien ne bouge.
 */
export function CountUp({ value, duration = 1200 }: { value: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || value <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const fmt = (n: number) => Math.round(n).toLocaleString("fr-FR");
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      el.textContent = fmt(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      el.textContent = fmt(value);
    };
  }, [value, duration]);
  return <span ref={ref} className="num">{value.toLocaleString("fr-FR")}</span>;
}
