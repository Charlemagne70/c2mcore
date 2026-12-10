import Link from "next/link";

/** Onglets en liens (?param=valeur) : partageables et sans JavaScript. */
export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <nav className="mb-4 flex gap-1 overflow-x-auto rounded-xl border border-line bg-elev/60 p-1 text-sm" aria-label="Onglets">
      {items.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? "page" : undefined}
          className={`whitespace-nowrap rounded-lg px-4 py-2 ${t.key === active ? "bg-gold font-semibold text-bg" : "text-dim hover:bg-elev-2 hover:text-ink"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
