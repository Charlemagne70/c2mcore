"use client";

import { useT } from "@/i18n/client";
import { msg } from "@/i18n/translate";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Avatar } from "@/components/icons";
import { formatPower } from "@/lib/format";
import type { Suggestion } from "@/app/api/ui/suggest/route";

const TYPE_LABEL = { player: msg("Joueur"), alliance: msg("Alliance"), kingdom: msg("Royaume") } as const;

/**
 * Recherche instantanée : suggestions pendant la frappe (joueurs, alliances,
 * royaume), navigation au clavier ; Entrée sans sélection ouvre /search.
 */
export function SearchBox({ defaultValue = "", big = false, compact = false }: { defaultValue?: string; big?: boolean; compact?: boolean }) {
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState(defaultValue);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Raccourci global (barre du haut) : « / » ou Ctrl/⌘+K place le curseur dans la recherche.
  useEffect(() => {
    if (!compact) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [compact]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/ui/suggest?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        if (res.ok) {
          const data = (await res.json()) as { items: Suggestion[] };
          setItems(data.items);
          setActive(-1);
        }
      } catch {
        /* requête annulée ou réseau : on garde les suggestions précédentes */
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const visible = q.trim().length >= 2 ? items : [];

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(visible.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(-1, i - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "Enter" && open && active >= 0 && visible[active]) {
      e.preventDefault();
      go(visible[active].href);
    }
  };

  const height = big ? "h-14 text-lg" : compact ? "h-9 text-sm" : "h-10";
  const t = useT();
  const showList = open && q.trim().length >= 2 && (visible.length > 0 || !loading);

  return (
    <div ref={boxRef} className={`relative ${compact ? "w-52 2xl:w-64" : "w-full"}`}>
      <form action="/search" className="relative flex w-full gap-2" role="search">
        <svg viewBox="0 0 24 24" className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-dim ${big ? "h-5 w-5" : "h-4 w-4"}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input
          ref={inputRef}
          name="q"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          autoComplete="off"
          placeholder={compact ? t("Joueur, alliance, royaume…") : t("Pseudo, ID ou royaume…")}
          aria-label={t("Rechercher")}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          className={`w-full rounded-xl border border-line bg-bg/60 pl-11 pr-4 text-ink shadow-[inset_0_1px_0_#ffffff08] placeholder:text-dim/80 transition focus:border-gold/70 focus:bg-bg/80 focus:shadow-[0_0_0_4px_#e8b84a1a] focus:outline-none ${height}`}
        />
        {compact && !q && (
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-line bg-elev px-1.5 text-[10px] font-semibold text-dim" aria-hidden>
            /
          </kbd>
        )}
        {!compact && <button className={`btn-gold hidden whitespace-nowrap rounded-xl px-6 sm:block ${height}`}>{t("Chercher")}</button>}
      </form>

      {showList && (
        <ul id={listId} role="listbox" className="absolute right-0 z-30 mt-2 max-h-[70vh] w-full min-w-80 overflow-y-auto rounded-xl border border-line bg-elev/95 p-1 shadow-2xl shadow-black/50 backdrop-blur-xl">
          {visible.length === 0 ? (
            <li className="px-3 py-2 text-sm text-dim">{t("Rien de déjà indexé. Entrée pour chercher : un Governor ID est demandé aux sources.")}</li>
          ) : (
            visible.map((it, i) => (
              <li
                key={it.href}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(it.href);
                }}
                className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm ${i === active ? "bg-elev-2" : ""}`}
              >
                {it.type === "player" ? (
                  <Avatar src={it.avatarUrl} name={it.label} size="sm" />
                ) : (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gold/40 text-[10px] font-bold text-gold">
                    {it.type === "kingdom" ? "K" : "A"}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ink">{it.label}</span>
                  <span className="block truncate text-xs text-dim">{t(TYPE_LABEL[it.type])} · {it.sub}</span>
                </span>
                {it.power && <span className="num shrink-0 text-xs text-dim">{formatPower(Number(it.power))}</span>}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
