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
import { I18nProvider, LanguageSwitcher } from "@/i18n/client";
import { clientMessages } from "@/i18n/messages";
import { getT } from "@/i18n/server";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
const cinzel = Cinzel({ subsets: ["latin"], display: "swap", weight: ["600", "700", "800"], variable: "--font-cinzel" });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: { default: `${SITE.name} — ${t(SITE.tagline)}`, template: `%s · ${SITE.name}` },
    description: t(SITE.description),
  };
}


export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { t, locale } = await getT();
  return (
    <html lang={locale} className={`${inter.variable} ${cinzel.variable}`} suppressHydrationWarning>
      <head>
        {/* Thème de Noël posé avant l'affichage (pas de clignotement) */}
        <script dangerouslySetInnerHTML={{ __html: FESTIVE_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <I18nProvider locale={locale} messages={clientMessages(locale)}>
        <Snow />
        <AnnounceBar />
        <HeaderShell>
            <Link href="/" className="group flex shrink-0 items-center gap-2.5" aria-label={`${SITE.name} — ${t("accueil")}`}>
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
            <div className="hidden sm:block"><LanguageSwitcher /></div>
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
              <p className="mt-3 max-w-sm text-dim">{t(SITE.description)}</p>
              <p className="mt-3 text-dim">
                <Link href="/account" className="text-ink/80 hover:text-gold">{t("Mon compte")}</Link> · <Link href="/account" className="text-ink/80 hover:text-gold">{t("clés d'API")}</Link>
              </p>
            </div>
            {NAV_GROUPS.filter((g) => g.pages.length > 1).map((g) => (
              <nav key={g.key} aria-label={t(g.label)} className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold/80">{t(g.label)}</p>
                {g.pages.map((p) => <Link key={p.href} href={p.href} className="block text-dim hover:text-gold">{t(p.label)}</Link>)}
                {g.key === "kvk" && <Link href="/calendar" className="block text-dim hover:text-gold">{t("Calendrier")}</Link>}
                {g.key === "outils" && <Link href="/gift-codes" className="block text-dim hover:text-gold">{t("Codes cadeaux")}</Link>}
              </nav>
            ))}
          </div>
          <div className="mx-auto max-w-6xl px-4 pb-4"><LanguageSwitcher /></div>
          <p className="mx-auto max-w-6xl px-4 pb-8 text-xs text-dim/70">
            {t("{site} est un outil communautaire indépendant, non affilié à Kingshot ni à son éditeur. Les noms et marques cités appartiennent à leurs propriétaires.", { site: SITE.name })}
          </p>
        </footer>
        </I18nProvider>
      </body>
    </html>
  );
}
