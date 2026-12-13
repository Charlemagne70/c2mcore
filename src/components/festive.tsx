"use client";

import { useT } from "@/i18n/client";
import { useSyncExternalStore } from "react";

/**
 * Thème de Noël : actif par défaut du 1er décembre au 6 janvier, désactivable
 * dans le menu (choix mémorisé dans le navigateur). L'attribut data-festive est
 * posé sur <html> avant l'affichage par FESTIVE_SCRIPT, puis tout l'habillage
 * (neige, guirlande, bonnet) est piloté en CSS : rien ne clignote au chargement.
 */
const KEY = "c2m:noel";
const EVENT = "c2m:noel";

export const FESTIVE_SCRIPT = `try{var v=localStorage.getItem("${KEY}"),d=new Date(),m=d.getMonth(),j=d.getDate();if(v==="on"||(v===null&&(m===11||(m===0&&j<=6))))document.documentElement.setAttribute("data-festive","")}catch(e){}`;

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};
const read = () => document.documentElement.hasAttribute("data-festive");

function setFestive(on: boolean) {
  document.documentElement.toggleAttribute("data-festive", on);
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* navigation privée */
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Interrupteur « Thème de Noël » (menu Outils et menu mobile). */
export function FestiveToggle({ className = "" }: { className?: string }) {
  const on = useSyncExternalStore(subscribe, read, () => false);
  const t = useT();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => setFestive(!on)}
      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-elev-2 ${className}`}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line text-base" aria-hidden>🎄</span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-ink">{t("Thème de Noël")}</span>
        <span className="block text-xs text-dim">{on ? t("Neige et guirlandes activées") : t("Désactivé")}</span>
      </span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? "bg-[#c0392b]" : "bg-line"}`} aria-hidden>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? "left-[1.125rem]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

// Générateur déterministe : même neige côté serveur et navigateur.
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}
const r = rng(25);
const FLAKES = Array.from({ length: 42 }, () => ({
  left: r() * 100,
  size: 3 + r() * 5,
  duration: 9 + r() * 14,
  delay: -r() * 20,
  drift: (r() - 0.5) * 80,
  opacity: 0.35 + r() * 0.5,
}));

/** Flocons qui tombent derrière le contenu (masqués hors thème et si l'animation est réduite). */
export function Snow() {
  return (
    <div aria-hidden className="festive-only festive-snow pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="festive-flake"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            ["--drift" as string]: `${f.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

const BULBS = ["#e74c3c", "#f1c40f", "#2ecc71", "#3498db", "#e8b84a"];

/** Guirlande lumineuse sous l'en-tête. */
export function Garland() {
  return (
    <div aria-hidden className="festive-only pointer-events-none absolute inset-x-0 -bottom-[7px] h-4 overflow-hidden">
      <svg className="h-4 w-full" preserveAspectRatio="none" viewBox="0 0 1200 16">
        <path d="M0 2 Q 30 12 60 2 T 120 2 T 180 2 T 240 2 T 300 2 T 360 2 T 420 2 T 480 2 T 540 2 T 600 2 T 660 2 T 720 2 T 780 2 T 840 2 T 900 2 T 960 2 T 1020 2 T 1080 2 T 1140 2 T 1200 2" fill="none" stroke="#1f5130" strokeWidth="1.5" />
      </svg>
      <div className="absolute inset-0 flex justify-around">
        {Array.from({ length: 20 }, (_, i) => (
          <span
            key={i}
            className="festive-bulb mt-[5px] h-[7px] w-[5px] rounded-full"
            style={{ background: BULBS[i % BULBS.length], color: BULBS[i % BULBS.length], animationDelay: `${(i % 5) * 0.4}s` }}
          />
        ))}
      </div>
    </div>
  );
}

/** Bonnet de Noël posé sur le blason. */
export function SantaHat() {
  return (
    <svg aria-hidden viewBox="0 0 32 24" className="festive-only pointer-events-none absolute -right-2 -top-3 h-5 w-7 rotate-[18deg]">
      <path d="M3 18 C6 8 14 2 22 4 C26 5 28 9 29 13 L25 12 C23 9 20 9 18 10 C14 12 12 16 11 18 Z" fill="#c0392b" />
      <rect x="1" y="16" width="16" height="5" rx="2.5" fill="#f5f5f5" />
      <circle cx="28.5" cy="14" r="3" fill="#f5f5f5" />
    </svg>
  );
}
