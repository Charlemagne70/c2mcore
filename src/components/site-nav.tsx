"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Glyph } from "@/components/glyphs";
import { SearchBox } from "@/components/search-box";

export type NavItem = readonly [href: string, label: string];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

/** Pictogramme de chaque rubrique (côté client : les fonctions ne traversent pas la frontière serveur). */
const ICONS: Record<string, (c?: string) => ReactNode> = {
  "/": Glyph.home,
  "/rankings": Glyph.trend,
  "/kingdoms": Glyph.castle,
  "/kvk": Glyph.swords,
  "/atelier": Glyph.shield,
  "/calendar": Glyph.hourglass,
  "/compare": Glyph.users,
  "/transfers": Glyph.arrows,
  "/gift-codes": Glyph.gift,
  "/search": Glyph.search,
};

const subscribeScroll = (cb: () => void) => {
  window.addEventListener("scroll", cb, { passive: true });
  return () => window.removeEventListener("scroll", cb);
};

/** En-tête collant qui se compacte et s'opacifie dès qu'on fait défiler la page. */
export function HeaderShell({ children }: { children: ReactNode }) {
  const scrolled = useSyncExternalStore(subscribeScroll, () => window.scrollY > 8, () => false);
  return (
    <header
      data-scrolled={scrolled || undefined}
      className="sticky top-0 z-30 border-b border-line/70 bg-bg/70 backdrop-blur-xl transition-[background-color,box-shadow] duration-300 data-[scrolled]:bg-bg/90 data-[scrolled]:shadow-[0_10px_30px_-12px_rgba(0,0,0,0.7)]"
    >
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold/50 to-transparent" />
      <div className={`mx-auto flex max-w-7xl items-center gap-3 px-4 transition-[height] duration-300 lg:gap-4 ${scrolled ? "h-14" : "h-16"}`}>{children}</div>
    </header>
  );
}

/** Liens de l'en-tête (grand écran) : pictogramme, rubrique courante soulignée d'or, « Plus » pour le reste. */
export function NavLinks({ items, more = [] }: { items: readonly NavItem[]; more?: readonly NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="hidden min-w-0 flex-1 items-center gap-0.5 text-sm lg:flex" aria-label="Rubriques">
      {items.map(([href, label]) => {
        const on = isActive(path, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`group relative flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 transition ${on ? "text-gold" : "text-dim hover:bg-elev hover:text-ink"}`}
          >
            <span className={`transition-transform group-hover:scale-110 ${on ? "text-gold" : "text-dim/80 group-hover:text-gold"}`}>{ICONS[href]?.("h-4 w-4")}</span>
            {label}
            <span
              aria-hidden
              className={`absolute inset-x-2.5 -bottom-[9px] h-0.5 rounded-full bg-gold shadow-[0_0_10px_var(--gold)] transition-opacity ${on ? "opacity-100" : "opacity-0"}`}
            />
          </Link>
        );
      })}
      {more.length > 0 && <MoreMenu items={more} path={path} />}
    </nav>
  );
}

function MoreMenu({ items, path }: { items: readonly NavItem[]; path: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const on = items.some(([href]) => isActive(path, href));
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-2 transition ${on || open ? "text-gold" : "text-dim hover:bg-elev hover:text-ink"}`}
      >
        Plus
        <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div role="menu" className="absolute left-0 top-full z-40 mt-2 w-56 animate-rise rounded-xl border border-line bg-elev/95 p-1.5 shadow-[0_20px_40px_-12px_#000] backdrop-blur-xl">
          {items.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 ${isActive(path, href) ? "bg-gold/10 text-gold" : "text-dim hover:bg-elev-2 hover:text-ink"}`}
            >
              <span className="text-gold">{ICONS[href]?.("h-4 w-4")}</span>
              {label}
              {href === "/atelier" && <span className="ml-auto rounded-full bg-gold/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold">nouveau</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/** Loupe seule, entre tablette et grand écran (la vraie barre de recherche n'y tient pas). */
export function SearchIconLink() {
  return (
    <Link href="/search" aria-label="Rechercher" className="hidden h-10 w-10 shrink-0 place-items-center rounded-lg border border-line text-dim transition hover:border-gold hover:text-gold lg:grid xl:hidden">
      {Glyph.search("h-4 w-4")}
    </Link>
  );
}

/** Menu mobile : bouton ☰ qui déplie la recherche et toutes les rubriques. */
export function MobileMenu({ items }: { items: readonly NavItem[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
        className="grid h-10 w-10 place-items-center rounded-lg border border-line text-ink hover:border-gold"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      {open && (
        <div id="mobile-menu" className="absolute inset-x-0 top-full border-b border-line bg-bg/95 px-4 pb-4 pt-3 shadow-xl backdrop-blur">
          <div className="md:hidden"><SearchBox /></div>
          <nav className="mt-3 grid grid-cols-2 gap-1 text-sm">
            {items.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2 rounded-lg px-3 py-2.5 ${isActive(path, href) ? "bg-elev text-gold" : "text-dim hover:bg-elev hover:text-ink"}`}
              >
                {ICONS[href]?.("h-4 w-4")}
                {label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </div>
  );
}

const TAB_BAR: NavItem[] = [
  ["/", "Accueil"],
  ["/rankings", "Classements"],
  ["/kingdoms", "Royaumes"],
  ["/kvk", "KvK"],
  ["/search", "Recherche"],
];

/** Barre d'onglets fixe en bas de l'écran sur mobile (le pouce y arrive). */
export function MobileTabBar() {
  const path = usePathname();
  return (
    <nav
      aria-label="Navigation rapide"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line/80 bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
    >
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/40 to-transparent" />
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TAB_BAR.map(([href, label]) => {
          const on = isActive(path, href);
          return (
            <li key={href}>
              <Link href={href} aria-current={on ? "page" : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium ${on ? "text-gold" : "text-dim"}`}>
                <span className={`grid h-7 w-11 place-items-center rounded-full transition ${on ? "bg-gold/15" : ""}`}>{ICONS[href]?.("h-5 w-5")}</span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
