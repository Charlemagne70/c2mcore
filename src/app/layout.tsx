import type { Metadata } from "next";
import { Cinzel, Inter } from "next/font/google";
import Link from "next/link";
import { Crest } from "@/components/crest";
import { FESTIVE_SCRIPT, SantaHat, Snow } from "@/components/festive";
import { SearchBox } from "@/components/search-box";
import { AnnounceBar } from "@/components/announce-bar";
import { HeaderShell, MobileMenu, MobileTabBar, NavLinks, SearchIconLink, SectionTabs } from "@/components/site-nav";
import { NAV_GROUPS } from "@/lib/nav";
import { UserMenu } from "@/components/user-menu";
import { SITE } from "@/lib/site";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
const cinzel = Cinzel({ subsets: ["latin"], display: "swap", weight: ["600", "700", "800"], variable: "--font-cinzel" });

export const metadata: Metadata = {
  title: { default: `${SITE.name} — ${SITE.tagline}`, template: `%s · ${SITE.name}` },
  description: SITE.description,
};


export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className={`${inter.variable} ${cinzel.variable}`} suppressHydrationWarning>
      <head>
        {/* Thème de Noël posé avant l'affichage (pas de clignotement) */}
        <script dangerouslySetInnerHTML={{ __html: FESTIVE_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <Snow />
        <AnnounceBar />
        <HeaderShell>
            <Link href="/" className="group flex shrink-0 items-center gap-2.5" aria-label={`${SITE.name} — accueil`}>
              <span className="relative">
                <Crest className="h-9 w-9 transition-transform duration-300 group-hover:scale-110" />
                <SantaHat />
              </span>
              <span className="whitespace-nowrap font-[family-name:var(--font-display)] text-xl font-bold tracking-wide">
                {SITE.short}
                <span className="gold-text"> Core</span>
              </span>
            </Link>
            <NavLinks />
            <div className="flex-1 lg:hidden" />
            <div className="hidden md:block lg:hidden xl:block">
              <SearchBox compact />
            </div>
            <SearchIconLink />
            <UserMenu />
            <MobileMenu />
        </HeaderShell>
        <main className="mx-auto max-w-6xl animate-rise px-4 py-8"><SectionTabs />{children}</main>
        <MobileTabBar />
        <footer className="mt-16 border-t border-line/60 bg-bg/60 pb-16 lg:pb-0">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr]">
            <div>
              <div className="flex items-center gap-2.5">
                <Crest className="h-8 w-8" />
                <span className="font-[family-name:var(--font-display)] text-lg font-bold">{SITE.short}<span className="gold-text"> Core</span></span>
              </div>
              <p className="mt-3 max-w-sm text-dim">{SITE.description}</p>
              <p className="mt-3 text-dim">
                <Link href="/account" className="text-ink/80 hover:text-gold">Mon compte</Link> · <Link href="/account" className="text-ink/80 hover:text-gold">clés d&apos;API</Link>
              </p>
            </div>
            {NAV_GROUPS.filter((g) => g.pages.length > 1).map((g) => (
              <nav key={g.key} aria-label={g.label} className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold/80">{g.label}</p>
                {g.pages.map((p) => <Link key={p.href} href={p.href} className="block text-dim hover:text-gold">{p.label}</Link>)}
                {g.key === "kvk" && <Link href="/calendar" className="block text-dim hover:text-gold">Calendrier</Link>}
                {g.key === "outils" && <Link href="/gift-codes" className="block text-dim hover:text-gold">Codes cadeaux</Link>}
              </nav>
            ))}
          </div>
          <p className="mx-auto max-w-6xl px-4 pb-8 text-xs text-dim/70">
            {SITE.name} est un outil communautaire indépendant, non affilié à Kingshot ni à son éditeur. Les noms et marques cités appartiennent à leurs propriétaires.
          </p>
        </footer>
      </body>
    </html>
  );
}
