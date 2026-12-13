import Link from "next/link";
import { Countdown } from "@/components/countdown";
import { Glyph } from "@/components/glyphs";
import { formatDateTime } from "@/lib/format";
import type { Milestone } from "@/lib/calendar";
import { getT } from "@/i18n/server";

const ICON: Record<string, (c?: string) => React.ReactNode> = {
  draw: Glyph.crown,
  battle: Glyph.swords,
  window: Glyph.hourglass,
  transfer: Glyph.arrows,
};

/** Tuiles de comptes à rebours des prochaines échéances. */
export async function Milestones({ items, scroll = false }: { items: Milestone[]; scroll?: boolean }) {
  const { t, tag } = await getT();
  if (items.length === 0) {
    return <p className="text-sm text-dim">{t("Les prochaines échéances apparaissent après la synchro quotidienne.")}</p>;
  }
  return (
    // scroll : sur téléphone, une rangée qui défile au doigt plutôt qu'une pile.
    <div className={scroll ? "-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-4"}>
      {items.map((m, i) => {
        const body = (
          <>
            <div className="flex items-center gap-2.5">
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border ${i === 0 ? "border-gold/50 bg-gold/15 text-gold-hi" : "border-line bg-bg/40 text-gold"}`}>
                {(ICON[m.key] ?? Glyph.hourglass)("h-4 w-4")}
              </span>
              <span className="text-xs font-semibold uppercase leading-snug tracking-[0.1em] text-dim">{t(m.label, m.vars)}</span>
            </div>
            <div className="mt-4"><Countdown to={m.at.toISOString()} /></div>
            <div className="mt-3 text-xs text-dim">{formatDateTime(m.at, tag)}{m.hint && ` · ${t(m.hint)}`}</div>
          </>
        );
        const cls = `tile relative overflow-hidden px-4 py-4 ${scroll ? "w-[78%] shrink-0 snap-start sm:w-auto" : ""} ${i === 0 ? "border-gold/40 shadow-[0_0_30px_-12px_var(--gold)]" : ""}`;
        return m.href ? (
          <Link key={m.key} href={m.href} className={cls}>{body}</Link>
        ) : (
          <div key={m.key} className={cls}>{body}</div>
        );
      })}
    </div>
  );
}
