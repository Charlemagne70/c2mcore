"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

/**
 * Image de l'île. Si elle manque ou a plus de 24 h et que l'onglet « Île » est
 * ouvert, demande un rendu à jour (~20 s) et suit son avancement.
 */
export function IslandImage({ id, nickname, hash, renderedLabel, stale, tab = "ile" }: {
  id: string;
  nickname: string;
  hash: string | null;
  renderedLabel: string | null;
  stale: boolean;
  tab?: string;
}) {
  const router = useRouter();
  const open = useSyncExternalStore(subscribe, () => window.location.hash.slice(1) === tab, () => false);
  const [state, setState] = useState<"idle" | "rendering" | "failed">("idle");
  const [elapsed, setElapsed] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    if (!stale || !open || started.current) return;
    started.current = true;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const t0 = Date.now();
    const tick = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 1000);
    const poll = async (n: number) => {
      try {
        const res = await fetch(`/api/ui/players/${encodeURIComponent(id)}/island/render`, { method: "POST" });
        const b = (await res.json()) as { status?: string; fetched?: boolean; retryAfter?: number };
        if (cancelled) return;
        if (b.status === "ready") {
          clearInterval(tick);
          setState("idle");
          if (b.fetched) router.refresh();
          return;
        }
        if (b.status === "rendering" && n < 12) {
          setState("rendering");
          timer = setTimeout(() => void poll(n + 1), (b.retryAfter ?? 10) * 1000);
          return;
        }
      } catch {
        /* réseau : traité comme un échec */
      }
      if (!cancelled) {
        clearInterval(tick);
        setState(hash ? "idle" : "failed");
      }
    };
    setState("rendering");
    void poll(1);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearInterval(tick);
    };
  }, [id, stale, open, hash, router]);

  const src = hash ? `/img/island/${id}/${hash}.webp` : null;
  return (
    <figure className="mb-5 overflow-hidden rounded-xl border border-line bg-bg/40">
      {src ? (
        <a href={src} target="_blank" rel="noopener" title="Voir l'île en grand" className="relative block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={`Île de ${nickname}`} width={1920} height={1493} loading="lazy" decoding="async" className={`h-auto w-full transition-opacity ${state === "rendering" ? "opacity-60" : ""}`} />
        </a>
      ) : (
        <div className="grid aspect-[1920/1493] w-full place-items-center bg-gradient-to-b from-sky-900/40 to-bg/60 text-center text-sm text-dim">
          {state === "failed" ? "Image de l'île indisponible pour le moment." : state === "rendering" ? "" : "Image de l'île pas encore générée."}
        </div>
      )}
      <figcaption className="flex items-center gap-2 px-3 py-1.5 text-[11px] text-dim">
        {state === "rendering" ? (
          <>
            <span aria-hidden className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-gold/30 border-t-gold" />
            <span role="status">Rendu de l&apos;île actuelle en cours… {elapsed > 0 && <span className="num">{elapsed} s</span>} (environ 20 s)</span>
          </>
        ) : (
          <span>{renderedLabel ? <>Rendu du {renderedLabel}</> : "Ouvre cet onglet pour générer l'image"}{src && " · touche l'image pour l'agrandir"}</span>
        )}
      </figcaption>
    </figure>
  );
}
