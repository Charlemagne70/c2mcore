import Link from "next/link";
import type { ReactNode } from "react";
import { AllianceFlag, Avatar } from "@/components/icons";

export function Card({ title, action, children, className = "" }: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel min-w-0 p-5 md:p-6 ${className}`}>
      {(title || action) && (
        <header className="mb-5 flex items-center justify-between gap-3">
          {title && (
            <h2 className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-[15px] font-bold tracking-[0.08em] text-ink">
              <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0" aria-hidden><path d="M5 0 10 5 5 10 0 5z" fill="var(--gold)" /></svg>
              {title}
            </h2>
          )}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function StatTile({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="tile tile-hover relative overflow-hidden px-4 py-4">
      <div aria-hidden className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-gold/10 blur-2xl" />
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">
        {icon && <span className="text-gold">{icon}</span>}
        {label}
      </div>
      <div className="num mt-2 text-[1.7rem] font-bold leading-none tracking-tight text-ink">{value}</div>
      {hint && <div className="mt-1.5 text-xs text-dim">{hint}</div>}
    </div>
  );
}

export function PageTitle({ kicker, title, children }: { kicker?: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-8">
      {kicker && (
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.28em] text-gold">
          <span className="h-px w-6 bg-gradient-to-r from-transparent to-gold" aria-hidden />
          {kicker}
        </div>
      )}
      <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-bold tracking-wide md:text-4xl">{title}</h1>
      {children && <div className="mt-3 max-w-3xl text-dim">{children}</div>}
    </div>
  );
}

/** Badge de royaume, lien vers sa fiche (ou `href`). Ne pas le placer dans un autre lien. */
export function KingdomBadge({ id, href }: { id: number; href?: string }) {
  return (
    <Link
      href={href ?? `/kingdoms/${id}`}
      className="num inline-flex items-center rounded-md border border-gold/35 bg-gradient-to-b from-gold/20 to-gold/5 px-1.5 py-0.5 text-xs font-bold text-gold-hi shadow-[0_0_12px_-4px_var(--gold)] transition hover:border-gold hover:shadow-[0_0_16px_-2px_var(--gold)]"
    >
      #{id}
    </Link>
  );
}

export function AllianceTag({ id, tag, flagUrl, flag = false }: { id: string; tag: string; flagUrl?: string | null; flag?: boolean }) {
  return (
    <Link href={`/alliances/${id}`} className="inline-flex items-center gap-1.5 font-semibold text-ink/80 hover:text-gold">
      {flag && <AllianceFlag src={flagUrl} tag={tag} />}[{tag}]
    </Link>
  );
}

/** Cellule « avatar + [TAG] pseudo » des tableaux de joueurs. */
export function PlayerCell({ p }: { p: { id: string; nickname: string; avatarUrl?: string | null; alliance?: { id: string; tag: string } | null } }) {
  return (
    <span className="flex items-center gap-2.5">
      <Avatar src={p.avatarUrl} name={p.nickname} size="sm" />
      <span className="truncate">
        {p.alliance && <><AllianceTag id={p.alliance.id} tag={p.alliance.tag} /> </>}
        <Link href={`/players/${p.id}`} className="hover:text-gold">{p.nickname}</Link>
      </span>
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line/80 bg-bg/30 p-6 text-center text-sm text-dim">{children}</p>;
}

export const th = "px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.12em] text-dim";
export const td = "px-3 py-2.5";
export const trow = "border-t border-line-soft transition-colors hover:bg-gold/[0.04]";
