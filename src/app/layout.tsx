import type { Metadata } from "next";
import Link from "next/link";
import { UserMenu } from "@/components/user-menu";
import { SITE } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${SITE.name} — ${SITE.tagline}`, template: `%s · ${SITE.name}` },
  description: SITE.description,
};

const NAV = [
  ["/kingdoms", "Royaumes"],
  ["/kvk", "KvK"],
  ["/compare", "Comparer"],
  ["/transfers", "Transferts"],
  ["/gift-codes", "Codes cadeaux"],
] as const;

function Crest() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
      <path d="M16 2 28 7v8c0 7.5-5.2 12.8-12 15-6.8-2.2-12-7.5-12-15V7z" fill="var(--bg-elev-2)" stroke="var(--gold)" strokeWidth="1.5" />
      <path d="m9 19 2.5-8 4.5 4 4.5-4 2.5 8z" fill="var(--gold)" />
    </svg>
  );
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body className="min-h-screen antialiased">
        <header className="sticky top-0 z-20 border-b border-line/80 bg-bg/80 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4">
            <Link href="/" className="flex items-center gap-2">
              <Crest />
              <span className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight">
                {SITE.short}
                <span className="text-gold"> Core</span>
              </span>
            </Link>
            <nav className="flex flex-1 gap-1 overflow-x-auto text-sm">
              {NAV.map(([href, label]) => (
                <Link key={href} href={href} className="whitespace-nowrap rounded-lg px-3 py-2 text-dim hover:bg-elev hover:text-ink">
                  {label}
                </Link>
              ))}
            </nav>
            <form action="/search" className="hidden md:block">
              <input
                name="q"
                placeholder="Rechercher…"
                aria-label="Rechercher un joueur"
                className="h-9 w-56 rounded-lg border border-line bg-elev px-3 text-sm placeholder:text-dim focus:border-gold focus:outline-none"
              />
            </form>
            <UserMenu />
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <footer className="mx-auto max-w-6xl space-y-1 px-4 pb-10 pt-6 text-xs text-dim">
          <p>
            Données joueurs, royaumes et KvK :{" "}
            <a href="https://mightpulse.com" className="text-ink/80 hover:text-gold" rel="noopener">MightPulse</a> et{" "}
            <a href="https://jeabslist.com" className="text-ink/80 hover:text-gold" rel="noopener">Jeabslist</a> ·{" "}
            <Link href="/status" className="text-ink/80 hover:text-gold">État des données</Link>
          </p>
          <p>{SITE.name} est un outil communautaire indépendant, non affilié à Kingshot ni à son éditeur.
          Les noms et marques cités appartiennent à leurs propriétaires.</p>
        </footer>
      </body>
    </html>
  );
}
