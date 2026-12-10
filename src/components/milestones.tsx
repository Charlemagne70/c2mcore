import Link from "next/link";
import { Countdown } from "@/components/countdown";
import { formatDateTime } from "@/lib/format";
import type { Milestone } from "@/lib/calendar";

/** Tuiles de comptes à rebours des prochaines échéances. */
export function Milestones({ items }: { items: Milestone[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-dim">Les prochaines échéances apparaissent après la synchro Jeabslist quotidienne.</p>;
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((m) => {
        const body = (
          <>
            <div className="text-xs uppercase tracking-wider text-dim">{m.label}</div>
            <div className="mt-2"><Countdown to={m.at.toISOString()} /></div>
            <div className="mt-1 text-xs text-dim">{formatDateTime(m.at)}{m.hint && ` · ${m.hint}`}</div>
          </>
        );
        return m.href ? (
          <Link key={m.key} href={m.href} className="rounded-xl border border-line bg-elev-2/70 px-4 py-3 hover:border-gold/60">{body}</Link>
        ) : (
          <div key={m.key} className="rounded-xl border border-line bg-elev-2/70 px-4 py-3">{body}</div>
        );
      })}
    </div>
  );
}
