"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Glyph } from "@/components/glyphs";
import { FestiveToggle, Garland } from "@/components/festive";
import { SearchBox } from "@/components/search-box";
import { matchPage, NAV_GROUPS, type NavGroup } from "@/lib/nav";
import { LanguageSwitcher, useT } from "@/i18n/client";
import { msg } from "@/i18n/translate";

/** Pictogramme de chaque page (côté client : les fonctions ne traversent pas la frontière serveur). */
const ICONS: Record<string, (c?: string) => ReactNode> = {
  "/": Glyph.home,
  "/rankings": Glyph.trend,
  "/kingdoms": Glyph.castle,
  "/transfers": Glyph.arrows,
  "/islands": Glyph.island,
  "/kvk": Glyph.swords,
  "/atelier": Glyph.shield,
  "/kvk/predict": Glyph.crown,
  "/tyrant": Glyph.crown,
  "/simulator": Glyph.swords,
  "/calendar": Glyph.hourglass,
  "/gift-codes": Glyph.gift,
  "/compare": Glyph.users,
  "/compare/kingdoms": Glyph.castle,
  "/status": Glyph.flag,
  "/search": Glyph.search,
};
const GROUP_ICON: Record<string, (c?: string) => ReactNode> = {
  classements: Glyph.trend,
  kvk: Glyph.swords,
  calendrier: Glyph.hourglass,
  codes: Glyph.gift,
  outils: Glyph.users,
};

function useCurrent() {
  const path = usePathname();
  const m = matchPage(path);
  return { path, group: m?.group.key ?? null, page: m?.page.href ?? null };
}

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
      <Garland />
      <div className={`mx-auto flex max-w-7xl items-center gap-3 px-4 transition-[height] duration-300 lg:gap-4 ${scrolled ? "h-14" : "h-16"}`}>{children}</div>
    </header>
  );
}

/** Liens de l'en-tête (grand écran) : une entrée par rubrique, menu déroulant quand elle a plusieurs pages. */
export function NavLinks() {
  const cur = useCurrent();
  const t = useT();
  return (
    <nav className="hidden min-w-0 flex-1 items-center gap-0.5 text-sm lg:flex" aria-label={t("Rubriques")}>
      {NAV_GROUPS.map((g) => {
        const on = cur.group === g.key;
        const inner = (
          <>
            <span className={`transition-transform group-hover:scale-110 ${on ? "text-gold" : "text-dim/80 group-hover:text-gold"}`}>{GROUP_ICON[g.key]?.("h-4 w-4")}</span>
            {t(g.label)}
            <span aria-hidden className={`absolute inset-x-2.5 -bottom-[9px] h-0.5 rounded-full bg-gold shadow-[0_0_10px_var(--gold)] transition-opacity ${on ? "opacity-100" : "opacity-0"}`} />
          </>
        );
        const cls = `group relative flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 transition ${on ? "text-gold" : "text-dim hover:bg-elev hover:text-ink"}`;
        return g.pages.length === 1 ? (
          <Link key={g.key} href={g.href} aria-current={on ? "page" : undefined} className={cls}>{inner}</Link>
        ) : (
          <GroupMenu key={g.key} group={g} current={cur.page} className={cls} extra={g.key === "outils" ? <FestiveToggle /> : undefined}>{inner}</GroupMenu>
        );
      })}
    </nav>
  );
}

/** Menu déroulant d'une rubrique : s'ouvre au survol ou au clic, se ferme avec Échap ou en cliquant ailleurs. */
function GroupMenu({ group, current, className, children, extra }: { group: NavGroup; current: string | null; className: string; children: ReactNode; extra?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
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
  const hover = (v: boolean) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(v), v ? 80 : 180);
  };
  return (
    <div ref={ref} className="relative" onMouseEnter={() => hover(true)} onMouseLeave={() => hover(false)}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className={className}>
        {children}
        <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div role="menu" className="absolute left-0 top-full z-40 mt-2 w-80 animate-rise rounded-2xl border border-line bg-elev/95 p-1.5 shadow-[0_20px_40px_-12px_#000] backdrop-blur-xl">
          {group.pages.map((p) => {
            const on = current === p.href;
            return (
              <Link
                key={p.href}
                href={p.href}
                role="menuitem"
                onClick={() => setOpen(false)}
                className={`flex items-start gap-3 rounded-xl px-3 py-2.5 ${on ? "bg-gold/10" : "hover:bg-elev-2"}`}
              >
                <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border ${on ? "border-gold/50 text-gold" : "border-line text-gold/80"}`}>{ICONS[p.href]?.("h-4 w-4")}</span>
                <span className="min-w-0">
                  <span className={`flex items-center gap-2 font-medium ${on ? "text-gold" : "text-ink"}`}>
                    {t(p.label)}
                    {p.badge && <span className="rounded-full bg-gold/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold">{t(p.badge)}</span>}
                  </span>
                  <span className="block text-xs text-dim">{t(p.desc)}</span>
                </span>
              </Link>
            );
          })}
          {extra && <div className="mt-1 border-t border-line-soft pt-1">{extra}</div>}
        </div>
      )}
    </div>
  );
}

/**
 * Onglets de rubrique, en haut des pages d'une rubrique à plusieurs pages :
 * on passe de « Salle de guerre » à « Atelier » sans rouvrir le menu.
 */
export function SectionTabs() {
  const path = usePathname();
  const t = useT();
  const m = matchPage(path);
  if (!m || m.group.pages.length < 2 || m.page.href !== path) return null;
  return (
    <nav aria-label={t(m.group.label)} className="-mx-4 mb-6 overflow-x-auto px-4 [scrollbar-width:none]">
      <ul className="flex w-max gap-1 rounded-xl border border-line bg-elev/60 p-1 text-sm">
        {m.group.pages.map((p) => {
          const on = p.href === m.page.href;
          return (
            <li key={p.href}>
              <Link
                href={p.href}
                aria-current={on ? "page" : undefined}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 transition ${on ? "bg-gold/15 text-gold" : "text-dim hover:bg-elev-2 hover:text-ink"}`}
              >
                {ICONS[p.href]?.("h-3.5 w-3.5")}
                {p.short ? <><span className="sm:hidden">{t(p.short)}</span><span className="hidden sm:inline">{t(p.label)}</span></> : t(p.label)}
                {p.badge && !on && <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-label={t(p.badge)} />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Loupe seule, entre tablette et grand écran (la vraie barre de recherche n'y tient pas). */
export function SearchIconLink() {
  const t = useT();
  return (
    <Link href="/search" aria-label={t("Rechercher")} className="hidden h-10 w-10 shrink-0 place-items-center rounded-lg border border-line text-dim transition hover:border-gold hover:text-gold lg:grid xl:hidden">
      {Glyph.search("h-4 w-4")}
    </Link>
  );
}

/** Sections du menu mobile : les rubriques d'une seule page sont réunies dans « Au quotidien ». */
const MOBILE_SECTIONS = (() => {
  const multi = NAV_GROUPS.filter((g) => g.pages.length > 1).map((g) => ({ label: g.label, pages: g.pages }));
  const daily = { label: msg("Au quotidien"), pages: NAV_GROUPS.filter((g) => g.pages.length === 1).flatMap((g) => g.pages) };
  return [...multi.slice(0, 2), daily, ...multi.slice(2)];
})();

/** Menu mobile : bouton ☰ qui déplie la recherche et toutes les rubriques, rangées par groupe. */
export function MobileMenu() {
  const cur = useCurrent();
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? t("Fermer le menu") : t("Ouvrir le menu")}
        className="grid h-10 w-10 place-items-center rounded-lg border border-line text-ink hover:border-gold"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      {open && (
        <div id="mobile-menu" className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-line bg-bg px-4 pb-24 pt-3 shadow-xl backdrop-blur">
          <div className="md:hidden"><SearchBox /></div>
          <nav className="mt-3 space-y-3 text-sm" aria-label={t("Toutes les rubriques")}>
            {MOBILE_SECTIONS.map((sec) => (
              <div key={sec.label}>
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-gold/80">{t(sec.label)}</p>
                <div className="grid grid-cols-2 gap-1">
                  {sec.pages.map((p) => (
                    <Link
                      key={p.href}
                      href={p.href}
                      onClick={() => setOpen(false)}
                      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2.5 ${cur.page === p.href ? "bg-elev text-gold" : "text-dim hover:bg-elev hover:text-ink"}`}
                    >
                      <span className="text-gold/80">{ICONS[p.href]?.("h-4 w-4")}</span>
                      <span className="min-w-0 truncate">{t(p.short ?? p.label)}</span>
                      {p.badge && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold" aria-label={t(p.badge)} />}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </nav>
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-line-soft bg-elev/40 p-1 text-sm">
            <LanguageSwitcher />
            <div className="flex-1"><FestiveToggle /></div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Barre d'onglets fixe en bas de l'écran sur mobile (le pouce y arrive). */
const TAB_BAR: { href: string; label: string; group: string | null }[] = [
  { href: "/", label: msg("Accueil"), group: null },
  { href: "/rankings", label: msg("Classements"), group: "classements" },
  { href: "/kvk", label: "KvK", group: "kvk" },
  { href: "/gift-codes", label: msg("Cadeaux"), group: "codes" },
  { href: "/search", label: msg("Recherche"), group: null },
];

export function MobileTabBar() {
  const cur = useCurrent();
  const tr = useT();
  return (
    <nav
      aria-label={tr("Navigation rapide")}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line/80 bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
    >
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/40 to-transparent" />
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TAB_BAR.map((t) => {
          const on = t.group ? cur.group === t.group : cur.path === t.href;
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={on ? "page" : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium ${on ? "text-gold" : "text-dim"}`}>
                <span className={`grid h-7 w-11 place-items-center rounded-full transition ${on ? "bg-gold/15" : ""}`}>{ICONS[t.href]?.("h-5 w-5")}</span>
                {tr(t.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
