"use client";
/* eslint-disable @next/next/no-img-element -- images distantes (CDN du jeu), tailles fixes */

import { useState } from "react";
import { img } from "@/lib/img";

// Fonds de secours : tons sourds de l'identité, jamais les couleurs de données.
const FALLBACK_BG = ["#1f2b4a", "#2a2440", "#1d3340", "#33291d", "#2b1f2f", "#1f3329"];

function hashIndex(s: string, n: number) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h) % n;
}

function initials(name: string) {
  const clean = name.replace(/[^\p{L}\p{N}]/gu, "");
  return (clean.slice(0, 2) || "?").toUpperCase();
}

const SIZES = { xs: "h-6 w-6 text-[10px]", sm: "h-8 w-8 text-xs", md: "h-12 w-12 text-sm", lg: "h-20 w-20 text-2xl" } as const;
type Size = keyof typeof SIZES;

/** Avatar de gouverneur : image du jeu, sinon initiales sur fond sourd. */
export function Avatar({ src, name, size = "sm", ring = false }: { src?: string | null; name: string; size?: Size; ring?: boolean }) {
  const [broken, setBroken] = useState(false);
  const base = `${SIZES[size]} shrink-0 rounded-full object-cover ${ring ? "ring-2 ring-gold/70 ring-offset-2 ring-offset-bg" : "ring-1 ring-line"}`;
  if (src && !broken) {
    return <img src={img(src)!} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className={base} />;
  }
  return (
    <span aria-hidden className={`${base} inline-flex items-center justify-center font-semibold text-ink/80`} style={{ background: FALLBACK_BG[hashIndex(name, FALLBACK_BG.length)] }}>
      {initials(name)}
    </span>
  );
}

/** Drapeau d'alliance, sinon écusson avec l'initiale du tag. */
export function AllianceFlag({ src, tag, size = "xs" }: { src?: string | null; tag: string; size?: Size }) {
  const [broken, setBroken] = useState(false);
  const box = `${SIZES[size]} shrink-0 rounded-md`;
  if (src && !broken) {
    return <img src={img(src)!} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className={`${box} object-contain`} />;
  }
  return (
    <span aria-hidden className={`${box} inline-flex items-center justify-center border border-gold/40 bg-gold-soft font-bold text-gold`}>
      {tag.slice(0, 1).toUpperCase()}
    </span>
  );
}

const RARITY_RING: Record<string, string> = {
  rare: "ring-sky-400/70",
  epic: "ring-violet-400/70",
  legendary: "ring-gold/80",
  mythic: "ring-rose-400/70",
};

/** Icône de héros ou de pièce d'équipement, avec un liseré selon la rareté. */
export function ItemIcon({ src, label, rarity, size = "md" }: { src?: string | null; label: string; rarity?: string | null; size?: Size }) {
  const [broken, setBroken] = useState(false);
  const ring = RARITY_RING[(rarity ?? "").toLowerCase()] ?? "ring-line";
  const box = `${SIZES[size]} shrink-0 rounded-lg bg-elev-2 ring-2 ${ring}`;
  if (src && !broken) {
    return <img src={img(src)!} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className={`${box} object-cover`} />;
  }
  return (
    <span aria-hidden className={`${box} inline-flex items-center justify-center font-semibold text-dim`}>
      {initials(label)}
    </span>
  );
}
