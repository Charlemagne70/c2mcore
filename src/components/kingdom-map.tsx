"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KingdomMapData, MapAlliance } from "@/lib/map/kingdom-map";
import { formatPower } from "@/lib/format";
import { useLocale, useT } from "@/i18n/client";
import { msg, type T } from "@/i18n/translate";

// Ordre fixe validé daltonisme sur fond sombre ; au-delà de 8 alliances : gris.
const PALETTE = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
const OTHER = "#6b7591";
const colorOf = (a: MapAlliance | undefined) => (a && a.color >= 0 ? PALETTE[a.color] : OTHER);

// Emprise au sol (cases) utilisée pour dessiner le territoire.
const FLAG_SIZE = 9;
const HALL_SIZE = 15;
const REFRESH_MS = 5 * 60_000;

type Layer = "territory" | "mines" | "cities" | "structures" | "outposts";
const LAYERS: { key: Layer; label: string }[] = [
  { key: "territory", label: msg("Territoire") },
  { key: "mines", label: msg("Mines") },
  { key: "cities", label: msg("Villes") },
  { key: "structures", label: msg("Bâtiments") },
  { key: "outposts", label: msg("Avant-postes") },
];

const STRUCT_LABEL: Record<string, string> = { fort: msg("Fort"), capital: msg("Capitale"), tower: msg("Tour"), world_boss: msg("Boss mondial"), nest: msg("Nid") };

interface Hit { kind: string; title: string; lines: string[]; sx: number; sy: number }

function ago(iso: string | null, t: T) {
  if (!iso) return "—";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return t("à l'instant");
  if (m < 60) return t("il y a {n} min", { n: m });
  const h = Math.round(m / 60);
  return h < 48 ? t("il y a {n} h", { n: h }) : t("il y a {n} j", { n: Math.round(h / 24) });
}

/**
 * Carte live d'un royaume : territoire des alliances, mines, villes connues,
 * bâtiments stratégiques et avant-postes. Zoom molette / pincement, glisser
 * pour se déplacer, survol pour le détail, légende cliquable pour isoler.
 */
export interface MapTarget { x: number; y: number; label: string }
const TARGET_ZOOM = 6;
/** Vue centrée sur une case (carte de 1200 cases par défaut, ajustée ensuite). */
const centeredOn = (t: MapTarget, zoom: number, size: number, bound: number) =>
  clampView({ zoom, x: t.x - bound / zoom / 2, y: t.y - bound / zoom / 2 }, size, bound);

export function KingdomMap({ kid, target }: { kid: number; target?: MapTarget | null }) {
  const [data, setData] = useState<KingdomMapData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const t = useT();
  const { tag } = useLocale();
  const [layers, setLayers] = useState<Record<Layer, boolean>>({ territory: true, mines: true, cities: true, structures: true, outposts: true });
  const [focus, setFocus] = useState<number | null>(null);
  const [hit, setHit] = useState<Hit | null>(null);
  // x,y : coin haut-gauche en cases. Avec un joueur ciblé, on part zoomé sur lui.
  const [view, setView] = useState(() => (target ? centeredOn(target, TARGET_ZOOM, 600, 1200) : { zoom: 1, x: 0, y: 0 }));
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const terrRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState(600);
  const drag = useRef<{ px: number; py: number; vx: number; vy: number; moved: boolean } | null>(null);
  const pinch = useRef<{ d: number; zoom: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  // Chargement + rafraîchissement automatique.
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/ui/kingdoms/${kid}/map`);
        const j = (await res.json()) as { ok: boolean; map?: KingdomMapData; error?: string };
        if (!alive) return;
        if (j.ok && j.map) {
          setData(j.map);
          setError(null);
        } else setError(j.error === "rate_limited" ? msg("Trop de requêtes, réessaie dans un instant.") : msg("Carte indisponible pour ce royaume pour le moment."));
      } catch {
        if (alive) setError(msg("Connexion impossible."));
      }
    };
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [kid]);

  // Taille du canevas = largeur du conteneur (carré).
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize(Math.max(280, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const bound = data?.bound ?? 1200;
  const scale = (size / bound) * view.zoom; // pixels par case

  // Couche territoire pré-rendue (une fois par données / filtre), à 2 px par case.
  const territoryCanvas = useMemo(() => {
    if (typeof document === "undefined" || !data) return null;
    const res = 2;
    const c = document.createElement("canvas");
    c.width = c.height = bound * res;
    const ctx = c.getContext("2d")!;
    const tmp = document.createElement("canvas");
    tmp.width = tmp.height = bound * res;
    const t = tmp.getContext("2d")!;
    const byAlliance = new Map<number, [number, number, number][]>();
    for (const [code, x, y, a] of data.tiles) {
      if (code !== 0 && code !== 2) continue;
      (byAlliance.get(a) ?? byAlliance.set(a, []).get(a)!).push([code, x, y]);
    }
    for (const [a, list] of byAlliance) {
      t.clearRect(0, 0, tmp.width, tmp.height);
      t.fillStyle = colorOf(data.alliances[a]);
      for (const [code, x, y] of list) {
        const s = code === 2 ? HALL_SIZE : FLAG_SIZE;
        t.fillRect((x - s / 2) * res, (y - s / 2) * res, s * res, s * res);
      }
      // Même alliance = une seule teinte uniforme (pas de surépaisseur aux recouvrements).
      ctx.globalAlpha = focus == null || focus === a ? 0.38 : 0.07;
      ctx.drawImage(tmp, 0, 0);
    }
    return c;
  }, [data, bound, focus]);
  useEffect(() => {
    terrRef.current = territoryCanvas;
  }, [territoryCanvas]);

  const toScreen = useCallback((x: number, y: number) => [(x - view.x) * scale, (y - view.y) * scale] as const, [view, scale]);

  // Dessin.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = size * dpr;
    cv.height = size * dpr;
    const ctx = cv.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // Fond et quadrillage tous les 100 cases.
    const [ox, oy] = toScreen(0, 0);
    ctx.fillStyle = "#0b1224";
    ctx.fillRect(ox, oy, bound * scale, bound * scale);
    ctx.strokeStyle = "rgba(143,156,186,0.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let g = 0; g <= bound; g += 100) {
      const [gx] = toScreen(g, 0);
      const [, gy] = toScreen(0, g);
      ctx.moveTo(gx, oy);
      ctx.lineTo(gx, oy + bound * scale);
      ctx.moveTo(ox, gy);
      ctx.lineTo(ox + bound * scale, gy);
    }
    ctx.stroke();
    ctx.strokeStyle = "rgba(232,184,74,0.55)";
    ctx.strokeRect(ox, oy, bound * scale, bound * scale);
    if (!data) return;

    const visible = (a: number) => focus == null || focus === a;

    if (layers.territory && terrRef.current) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(terrRef.current, ox, oy, bound * scale, bound * scale);
    }

    if (layers.mines) {
      const r = Math.max(1, Math.min(3, scale * 0.9));
      for (const [code, x, y, a] of data.tiles) {
        if (code !== 1 || !visible(a)) continue;
        const [sx, sy] = toScreen(x, y);
        if (sx < -4 || sy < -4 || sx > size + 4 || sy > size + 4) continue;
        ctx.fillStyle = colorOf(data.alliances[a]);
        ctx.fillRect(sx - r / 2, sy - r / 2, r, r);
      }
    }

    if (layers.cities) {
      const r = Math.max(2, Math.min(5, scale * 1.2));
      for (const c of data.cities) {
        if (!visible(c.a)) continue;
        const [sx, sy] = toScreen(c.x, c.y);
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = "#edf1fa";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = colorOf(data.alliances[c.a]);
        ctx.stroke();
      }
    }

    // QG d'alliance : losange + tag (identité jamais portée par la seule couleur).
    for (const [code, x, y, a] of data.tiles) {
      if (code !== 2 || !visible(a)) continue;
      const [sx, sy] = toScreen(x, y);
      const r = Math.max(4, Math.min(9, scale * 3));
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r, sy);
      ctx.closePath();
      ctx.fillStyle = colorOf(data.alliances[a]);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#0b1224";
      ctx.stroke();
      const tag = data.alliances[a]?.tag;
      if (tag && (view.zoom >= 1.6 || focus === a || data.alliances[a]?.color >= 0)) {
        ctx.font = "600 11px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(7,11,23,0.9)";
        ctx.strokeText(tag, sx, sy - r - 4);
        ctx.fillStyle = "#edf1fa";
        ctx.fillText(tag, sx, sy - r - 4);
      }
    }

    if (layers.structures) {
      for (const s of data.structures) {
        const [sx, sy] = toScreen(s.x, s.y);
        const r = Math.max(6, Math.min(12, scale * 4));
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = s.a >= 0 ? colorOf(data.alliances[s.a]) : "#e8b84a";
        ctx.strokeStyle = "#ffe2a0";
        ctx.lineWidth = 2;
        ctx.fillRect(-r / 2, -r / 2, r, r);
        ctx.strokeRect(-r / 2, -r / 2, r, r);
        ctx.restore();
      }
    }

    if (layers.outposts) {
      for (const o of data.outposts) {
        if (o.x == null || o.y == null) continue;
        const [sx, sy] = toScreen(o.x, o.y);
        ctx.beginPath();
        ctx.arc(sx, sy, 6, 0, Math.PI * 2);
        ctx.fillStyle = o.state && /vuln|open|attack/i.test(o.state) ? "#ef4444" : "#e8b84a";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#0b1224";
        ctx.stroke();
      }
    }
  }, [data, layers, focus, size, scale, view, bound, toScreen, territoryCanvas]);

  // Zoom autour d'un point écran.
  const zoomAt = useCallback(
    (factor: number, sx: number, sy: number) => {
      setView((v) => {
        const zoom = Math.min(24, Math.max(1, v.zoom * factor));
        const s0 = (size / bound) * v.zoom;
        const s1 = (size / bound) * zoom;
        const wx = v.x + sx / s0;
        const wy = v.y + sy / s0;
        return clampView({ zoom, x: wx - sx / s1, y: wy - sy / s1 }, size, bound);
      });
    },
    [size, bound],
  );

  // La molette ne doit pas faire défiler la page quand elle zoome la carte.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = cv.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - rect.left, e.clientY - rect.top);
    };
    cv.addEventListener("wheel", onWheel, { passive: false });
    return () => cv.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const findHit = (sx: number, sy: number): Hit | null => {
    if (!data) return null;
    let best: Hit | null = null;
    let bestD = 12 * 12;
    const consider = (x: number, y: number, make: (px: number, py: number) => Hit) => {
      const [px, py] = toScreen(x, y);
      const d = (px - sx) ** 2 + (py - sy) ** 2;
      if (d < bestD) {
        bestD = d;
        best = make(px, py);
      }
    };
    const vis = (a: number) => focus == null || focus === a;
    if (layers.outposts)
      for (const o of data.outposts)
        if (o.x != null && o.y != null)
          consider(o.x, o.y, (px, py) => ({ kind: t("Avant-poste"), title: `${t("Avant-poste {id}", { id: o.id })}${o.level ? ` · ${t("niv. {n}", { n: o.level })}` : ""}`, lines: [o.tag ? t("Tenu par [{tag}]", { tag: o.tag }) : t("Libre"), o.state ?? ""].filter(Boolean), sx: px, sy: py }));
    if (layers.structures)
      for (const s of data.structures)
        consider(s.x, s.y, (px, py) => ({ kind: t("Bâtiment"), title: STRUCT_LABEL[s.type] ? t(STRUCT_LABEL[s.type]) : s.type, lines: [s.tag ? t("Tenu par [{tag}]", { tag: s.tag }) : t("Non occupé"), `X ${s.x} · Y ${s.y}`], sx: px, sy: py }));
    for (const [code, x, y, a] of data.tiles)
      if (code === 2 && vis(a)) {
        const al = data.alliances[a];
        consider(x, y, (px, py) => ({ kind: t("QG"), title: al ? `${t("QG")} [${al.tag}]${al.name ? ` ${al.name}` : ""}` : t("QG d'alliance"), lines: [al?.power ? t("Puissance {v}", { v: formatPower(al.power) }) : "", `X ${x} · Y ${y}`].filter(Boolean), sx: px, sy: py }));
      }
    if (layers.cities)
      for (const c of data.cities)
        if (vis(c.a)) {
          const al = data.alliances[c.a];
          consider(c.x, c.y, (px, py) => ({ kind: t("Ville"), title: c.name, lines: [al ? `[${al.tag}]` : "", c.lvl ? t("Château {n}", { n: c.lvl }) : "", `X ${c.x} · Y ${c.y}`, c.seenAt ? t("vue {ago}", { ago: ago(c.seenAt, t) }) : ""].filter(Boolean), sx: px, sy: py }));
        }
    return best;
  };

  const local = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top] as const;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = local(e);
    pointers.current.set(e.pointerId, { x, y });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.zoom };
      drag.current = null;
    } else drag.current = { px: x, py: y, vx: view.x, vy: view.y, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const [x, y] = local(e);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x, y });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const factor = Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d;
      const target = Math.min(24, Math.max(1, pinch.current.zoom * factor));
      zoomAt(target / view.zoom, (a.x + b.x) / 2, (a.y + b.y) / 2);
      return;
    }
    if (drag.current) {
      const dx = x - drag.current.px;
      const dy = y - drag.current.py;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.current.moved = true;
      if (drag.current.moved) {
        setView((v) => clampView({ ...v, x: drag.current!.vx - dx / scale, y: drag.current!.vy - dy / scale }, size, bound));
        setHit(null);
        return;
      }
    }
    if (e.pointerType === "mouse") setHit(findHit(x, y));
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const [x, y] = local(e);
    if (drag.current && !drag.current.moved && e.pointerType !== "mouse") setHit(findHit(x, y));
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    drag.current = null;
  };

  const totals = useMemo(() => {
    if (!data) return null;
    return {
      flags: data.tiles.filter((t) => t[0] === 0).length,
      mines: data.tiles.filter((t) => t[0] === 1).length,
      halls: data.tiles.filter((t) => t[0] === 2).length,
    };
  }, [data]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          {LAYERS.map((l) => (
            <button
              key={l.key}
              type="button"
              onClick={() => setLayers((s) => ({ ...s, [l.key]: !s[l.key] }))}
              aria-pressed={layers[l.key]}
              className={`rounded-full border px-3 py-1.5 font-medium transition ${layers[l.key] ? "border-gold/50 bg-gold/15 text-gold" : "border-line text-dim hover:text-ink"}`}
            >
              {t(l.label)}
            </button>
          ))}
          <span className="ml-auto flex gap-1">
            <button type="button" onClick={() => zoomAt(1.5, size / 2, size / 2)} className="h-8 w-8 rounded-lg border border-line text-ink hover:border-gold" aria-label={t("Zoomer")}>+</button>
            <button type="button" onClick={() => zoomAt(1 / 1.5, size / 2, size / 2)} className="h-8 w-8 rounded-lg border border-line text-ink hover:border-gold" aria-label={t("Dézoomer")}>−</button>
            {target && (
              <button type="button" onClick={() => setView(centeredOn(target, Math.max(view.zoom, TARGET_ZOOM), size, bound))} className="h-8 rounded-lg border border-gold/60 bg-gold/15 px-2 font-semibold text-gold hover:bg-gold/25">
                {t("Centrer sur {name}", { name: target.label })}
              </button>
            )}
            <button type="button" onClick={() => setView({ zoom: 1, x: 0, y: 0 })} className="h-8 rounded-lg border border-line px-2 text-dim hover:border-gold hover:text-ink">{t("Vue entière")}</button>
          </span>
        </div>

        <div ref={wrapRef} className="relative overflow-hidden rounded-xl border border-gold/25 bg-[#070b17] shadow-[0_0_40px_-20px_var(--gold)]">
          <canvas
            ref={canvasRef}
            style={{ width: size, height: size }}
            className="block cursor-grab touch-none active:cursor-grabbing"
            role="img"
            aria-label={t("Carte du royaume {id} : territoires des alliances, mines, villes et bâtiments", { id: kid })}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onPointerLeave={() => setHit(null)}
          />
          {!data && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-dim">
              {error ? t(error) : (
                <span className="flex flex-col items-center gap-3">
                  <span className="h-8 w-8 animate-spin rounded-full border-2 border-gold/30 border-t-gold" aria-hidden />
                  {t("Lecture de la carte… (jusqu'à 30 s la première fois)")}
                </span>
              )}
            </div>
          )}
          {target && (() => {
            const [tx, ty] = toScreen(target.x, target.y);
            if (tx < -20 || ty < -20 || tx > size + 20 || ty > size + 20) return null;
            return (
              <div className="pointer-events-none absolute z-[5]" style={{ left: tx, top: ty }} aria-hidden>
                <span className="absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full border-2 border-gold" />
                <span className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold shadow-[0_0_16px_var(--gold)] ring-4 ring-[#070b17]" />
                <span className="absolute -translate-x-1/2 -translate-y-[2.6rem] whitespace-nowrap rounded-md border border-gold/50 bg-bg/90 px-2 py-0.5 text-[11px] font-semibold text-gold">
                  {target.label} · X {target.x} Y {target.y}
                </span>
              </div>
            );
          })()}
          {hit && (
            <div
              className="pointer-events-none absolute z-10 min-w-40 -translate-x-1/2 -translate-y-full rounded-xl border border-gold/30 bg-bg/95 px-3 py-2 text-xs shadow-2xl backdrop-blur-md"
              style={{ left: Math.min(Math.max(hit.sx, 90), size - 90), top: Math.max(hit.sy - 10, 70) }}
            >
              <div className="text-[10px] uppercase tracking-wider text-gold">{hit.kind}</div>
              <div className="font-semibold text-ink">{hit.title}</div>
              {hit.lines.map((l) => <div key={l} className="text-dim">{l}</div>)}
            </div>
          )}
        </div>
        {data && (
          <p className="mt-2 text-xs text-dim">
            {t("Relevé {ago}", { ago: ago(data.observedAt, t) })}{data.stale ? ` (${t("ancien")})` : ""} · {t("rechargé {ago}", { ago: ago(data.fetchedAt, t) })} · {t("actualisation automatique")}
            {data.partial ? ` · ${t("certaines alliances n'ont pas pu être lues, elles apparaîtront au prochain rechargement")}` : ""}. {t("Les villes ne sont connues que lorsqu'elles ont été repérées.")}
          </p>
        )}
      </div>

      <aside className="space-y-4">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-dim">{t("Alliances")}</h3>
            {focus != null && <button type="button" onClick={() => setFocus(null)} className="text-xs text-gold hover:underline">{t("Tout afficher")}</button>}
          </div>
          {!data ? <p className="text-sm text-dim">…</p> : data.alliances.length === 0 ? <p className="text-sm text-dim">{t("Aucune alliance repérée.")}</p> : (
            <ul className="max-h-[420px] space-y-1 overflow-y-auto pr-1 text-sm">
              {data.alliances.map((a, i) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => setFocus(focus === i ? null : i)}
                    aria-pressed={focus === i}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition ${focus === i ? "bg-gold/15" : focus != null ? "opacity-50 hover:opacity-100" : "hover:bg-elev-2"}`}
                  >
                    <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: colorOf(a) }} />
                    <span className="font-semibold">[{a.tag}]</span>
                    <span className="min-w-0 flex-1 truncate text-dim">{a.name}</span>
                    <span className="num text-xs text-dim">{a.power ? formatPower(a.power) : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {totals && (
          <dl className="grid grid-cols-2 gap-2 text-xs">
            {[
              [t("QG"), totals.halls],
              [t("Drapeaux"), totals.flags],
              [t("Mines"), totals.mines],
              [t("Villes repérées"), data!.cities.length],
            ].map(([k, v]) => (
              <div key={k} className="tile px-3 py-2">
                <dt className="text-dim">{k}</dt>
                <dd className="num text-base font-semibold text-ink">{Number(v).toLocaleString(tag)}</dd>
              </div>
            ))}
          </dl>
        )}
        {data && data.outposts.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-dim">{t("Avant-postes ({n})", { n: data.outposts.length })}</h3>
            <ul className="max-h-64 space-y-1 overflow-y-auto pr-1 text-xs">
              {data.outposts.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 hover:bg-elev-2">
                  <span>#{o.id}{o.level ? ` · ${t("niv. {n}", { n: o.level })}` : ""}</span>
                  <span className="text-dim">{o.tag ? `[${o.tag}]` : t("libre")}</span>
                  <span className="text-dim">{o.state ?? ""}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}

function clampView(v: { zoom: number; x: number; y: number }, size: number, bound: number) {
  const span = bound / v.zoom; // cases visibles
  return { zoom: v.zoom, x: Math.min(Math.max(0, v.x), bound - span), y: Math.min(Math.max(0, v.y), bound - span) };
}
