"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ISLAND_RENDER } from "@/components/live-refresh";
import { useT } from "@/i18n/client";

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
  const t = useT();
  const open = useSyncExternalStore(subscribe, () => window.location.hash.slice(1) === tab, () => false);
  const [state, setState] = useState<"idle" | "rendering" | "failed">("idle");
  const [elapsed, setElapsed] = useState(0);
  const started = useRef(false);
  /** Rendu lancé par le bouton « Mettre à jour » (suivi par la barre de mise à jour). */
  const [external, setExternal] = useState(false);

  useEffect(() => {
    const on = (e: Event) => setExternal(!!(e as CustomEvent<boolean>).detail);
    window.addEventListener(ISLAND_RENDER, on);
    return () => window.removeEventListener(ISLAND_RENDER, on);
  }, []);

  useEffect(() => {
    if (!external) return;
    const t0 = Date.now();
    const tick = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => {
      clearInterval(tick);
      setElapsed(0);
    };
  }, [external]);

  useEffect(() => {
    if (!stale || !open || started.current || external) return;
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
  }, [id, stale, open, hash, router, external]);

  const shown = external ? "rendering" : state;
  const src = hash ? `/img/island/${id}/${hash}.webp` : null;
  return (
    <figure className="mb-5 overflow-hidden rounded-xl border border-line bg-bg/40">
      {src ? (
        <a href={src} target="_blank" rel="noopener" title={t("Voir l'île en grand")} className="relative block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={t("Île de {name}", { name: nickname })} width={1920} height={1493} loading="lazy" decoding="async" className={`h-auto w-full transition-opacity ${shown === "rendering" ? "opacity-60" : ""}`} />
        </a>
      ) : (
        <div className="grid aspect-[1920/1493] w-full place-items-center bg-gradient-to-b from-sky-900/40 to-bg/60 text-center text-sm text-dim">
          {shown === "failed" ? t("Image de l'île indisponible pour le moment.") : shown === "rendering" ? "" : t("Image de l'île pas encore générée.")}
        </div>
      )}
      <figcaption className="flex items-center gap-2 px-3 py-1.5 text-[11px] text-dim">
        {shown === "rendering" ? (
          <>
            <span aria-hidden className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-gold/30 border-t-gold" />
            <span role="status">{t("Rendu de l'île actuelle en cours…")} {elapsed > 0 && <span className="num">{elapsed} s</span>} {t("(environ 20 s)")}</span>
          </>
        ) : (
          <span>{renderedLabel ? t("Rendu du {date}", { date: renderedLabel }) : t("Ouvre cet onglet pour générer l'image")}{src && ` · ${t("touche l'image pour l'agrandir")}`}</span>
        )}
      </figcaption>
    </figure>
  );
}
