import type { Metadata } from "next";
import { Cinzel, Inter } from "next/font/google";
import Link from "next/link";
import { Crest } from "@/components/crest";
import { SearchBox } from "@/components/search-box";
import { AnnounceBar } from "@/components/announce-bar";
import { HeaderShell, MobileMenu, MobileTabBar, NavLinks, SearchIconLink } from "@/components/site-nav";
import { UserMenu } from "@/components/user-menu";
import { SITE } from "@/lib/site";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
const cinzel = Cinzel({ subsets: ["latin"], display: "swap", weight: ["600", "700", "800"], variable: "--font-cinzel" });

export const metadata: Metadata = {
  title: { default: `${SITE.name} — ${SITE.tagline}`, template: `%s · ${SITE.name}` },
  description: SITE.description,
};

const PRIMARY = [
  ["/rankings", "Classements"],
  ["/kingdoms", "Royaumes"],
  ["/kvk", "KvK"],
  ["/calendar", "Calendrier"],
  ["/gift-codes", "Codes cadeaux"],
] as const;
const MORE = [
  ["/atelier", "Atelier KvK"],
  ["/compare", "Comparer"],
  ["/transfers", "Transferts"],
] as const;
const NAV = [...PRIMARY, ...MORE];

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className={`${inter.variable} ${cinzel.variable}`}>
      <body className="min-h-screen antialiased">
        <AnnounceBar />
        <HeaderShell>
            <Link href="/" className="group flex shrink-0 items-center gap-2.5" aria-label={`${SITE.name} — accueil`}>
              <Crest className="h-9 w-9 transition-transform duration-300 group-hover:scale-110" />
              <span className="whitespace-nowrap font-[family-name:var(--font-display)] text-xl font-bold tracking-wide">
                {SITE.short}
                <span className="gold-text"> Core</span>
              </span>
            </Link>
            <NavLinks items={PRIMARY} more={MORE} />
            <div className="flex-1 lg:hidden" />
            <div className="hidden md:block lg:hidden xl:block">
              <SearchBox compact />
            </div>
            <SearchIconLink />
            <UserMenu />
            <MobileMenu items={NAV} />
        </HeaderShell>
        <main className="mx-auto max-w-6xl animate-rise px-4 py-8">{children}</main>
        <MobileTabBar />
        <footer className="mt-16 border-t border-line/60 bg-bg/60 pb-16 lg:pb-0">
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
              <p>Données collectées et consolidées par l&apos;API {SITE.short} Core · <Link href="/account" className="text-ink/80 hover:text-gold">clés d&apos;API</Link></p>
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
