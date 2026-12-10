"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { SearchBox } from "@/components/search-box";

export type NavItem = readonly [href: string, label: string];

const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** Liens de l'en-tête (grand écran), avec la rubrique courante en évidence. */
export function NavLinks({ items }: { items: readonly NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="hidden flex-1 gap-0.5 text-sm lg:flex">
      {items.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(path, href) ? "page" : undefined}
          className={`whitespace-nowrap rounded-lg px-2.5 py-2 transition xl:px-3 ${isActive(path, href) ? "bg-elev text-gold" : "text-dim hover:bg-elev hover:text-ink"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** Menu mobile : bouton ☰ qui déplie la recherche et les rubriques. */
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
        <div id="mobile-menu" className="absolute inset-x-0 top-16 border-b border-line bg-bg/95 px-4 pb-4 pt-3 shadow-xl backdrop-blur">
          <div className="md:hidden"><SearchBox /></div>
          <nav className="mt-3 grid grid-cols-2 gap-1 text-sm">
            {items.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className={`rounded-lg px-3 py-2.5 ${isActive(path, href) ? "bg-elev text-gold" : "text-dim hover:bg-elev hover:text-ink"}`}
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </div>
  );
}
