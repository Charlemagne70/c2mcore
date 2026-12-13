"use client";

import { useState } from "react";

/** Image d'apparence ; si la source n'a pas l'image, une vignette neutre. */
export function SkinImage({ src, label }: { src: string; label: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="grid h-24 w-full max-w-[9rem] place-items-center overflow-hidden rounded-xl border border-line bg-gradient-to-b from-elev-2 to-bg/60 p-2">
      {broken ? (
        <span aria-hidden className="text-3xl text-dim">✦</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={label} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="max-h-full max-w-full object-contain" />
      )}
    </div>
  );
}
