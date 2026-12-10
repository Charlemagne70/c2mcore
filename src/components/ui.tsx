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
    <section className={`rounded-2xl border border-line bg-elev/80 p-5 shadow-lg shadow-black/20 ${className}`}>
      {(title || action) && (
        <header className="mb-4 flex items-center justify-between gap-3">
          {title && (
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-dim">
              <span className="h-3 w-1 rounded-full bg-gold" aria-hidden />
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

export function StatTile({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-elev-2/70 px-4 py-3">
      <div className="text-xs uppercase tracking-wider text-dim">{label}</div>
      <div className="num mt-1 text-2xl font-semibold text-ink">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-dim">{hint}</div>}
    </div>
  );
}

export function PageTitle({ kicker, title, children }: { kicker?: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6">
      {kicker && <div className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">{kicker}</div>}
      <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">{title}</h1>
      {children && <div className="mt-2 text-dim">{children}</div>}
    </div>
  );
}

export function KingdomBadge({ id }: { id: number }) {
  return (
    <Link
      href={`/kingdoms/${id}`}
      className="num inline-flex items-center rounded-md border border-gold/40 bg-gold-soft px-1.5 py-0.5 text-xs font-semibold text-gold hover:border-gold"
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
  return <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-dim">{children}</p>;
}

export const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-dim";
export const td = "px-3 py-2";
export const trow = "border-t border-line/70 hover:bg-elev-2/60";
