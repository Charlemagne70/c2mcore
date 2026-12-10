"use client";

import { useState } from "react";

/** Bouton « Copier » avec retour visuel. */
export function CopyButton({ text, label = "Copier" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* presse-papiers refusé : l'utilisateur peut sélectionner le code */
        }
      }}
      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${done ? "border-good/60 text-good" : "border-gold/50 text-gold hover:bg-gold-soft"}`}
      aria-live="polite"
    >
      {done ? "Copié ✓" : label}
    </button>
  );
}
