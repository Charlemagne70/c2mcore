import type { Metadata } from "next";
import { Cinzel, Inter } from "next/font/google";
import Link from "next/link";
import { Crest } from "@/components/crest";
import { SearchBox } from "@/components/search-box";
import { MobileMenu, NavLinks } from "@/components/site-nav";
import { UserMenu } from "@/components/user-menu";
import { SITE } from "@/lib/site";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
const cinzel = Cinzel({ subsets: ["latin"], display: "swap", weight: ["600", "700", "800"], variable: "--font-cinzel" });

export const metadata: Metadata = {
  title: { default: `${SITE.name} — ${SITE.tagline}`, template: `%s · ${SITE.name}` },
  description: SITE.description,
};

const NAV = [
  ["/rankings", "Classements"],
  ["/kingdoms", "Royaumes"],
  ["/kvk", "KvK"],
  ["/calendar", "Calendrier"],
  ["/compare", "Comparer"],
  ["/transfers", "Transferts"],
  ["/gift-codes", "Codes cadeaux"],
] as const;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className={`${inter.variable} ${cinzel.variable}`}>
      <body className="min-h-screen antialiased">
        <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/70 backdrop-blur-xl">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold/50 to-transparent" />
          <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 lg:gap-5">
            <Link href="/" className="group flex shrink-0 items-center gap-2.5" aria-label={`${SITE.name} — accueil`}>
              <Crest className="h-9 w-9 transition-transform duration-300 group-hover:scale-110" />
              <span className="whitespace-nowrap font-[family-name:var(--font-display)] text-xl font-bold tracking-wide">
                {SITE.short}
                <span className="gold-text"> Core</span>
              </span>
            </Link>
            <NavLinks items={NAV} />
            <div className="flex-1 lg:hidden" />
            <div className="hidden md:block">
              <SearchBox compact />
            </div>
            <UserMenu />
            <MobileMenu items={NAV} />
          </div>
        </header>
        <main className="mx-auto max-w-6xl animate-rise px-4 py-8">{children}</main>
        <footer className="mt-16 border-t border-line/60 bg-bg/60">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm md:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <div className="flex items-center gap-2.5">
                <Crest className="h-8 w-8" />
                <span className="font-[family-name:var(--font-display)] text-lg font-bold">{SITE.short}<span className="gold-text"> Core</span></span>
              </div>
              <p className="mt-3 max-w-sm text-dim">{SITE.description}</p>
            </div>
            <nav aria-label="Rubriques" className="grid grid-cols-2 content-start gap-x-4 gap-y-1.5">
              {NAV.map(([href, label]) => <Link key={href} href={href} className="text-dim hover:text-gold">{label}</Link>)}
            </nav>
            <div className="space-y-1.5 text-dim">
              <p>Données : <a href="https://mightpulse.com" className="text-ink/80 hover:text-gold" rel="noopener">MightPulse</a> &amp; <a href="https://jeabslist.com" className="text-ink/80 hover:text-gold" rel="noopener">Jeabslist</a></p>
              <p><Link href="/status" className="text-ink/80 hover:text-gold">État des données</Link> · <Link href="/account" className="text-ink/80 hover:text-gold">Mon compte</Link></p>
            </div>
          </div>
          <p className="mx-auto max-w-6xl px-4 pb-8 text-xs text-dim/70">
            {SITE.name} est un outil communautaire indépendant, non affilié à Kingshot ni à son éditeur. Les noms et marques cités appartiennent à leurs propriétaires.
          </p>
        </footer>
      </body>
    </html>
  );
}
