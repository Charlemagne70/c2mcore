import { Countdown } from "@/components/countdown";
import { formatDateTime } from "@/lib/format";

type Ev = { id: string; name: string; category: string; beginAt: Date; endAt: Date };

/** Événements d'un royaume : en cours (fin dans…) puis à venir (début dans…). */
export function KingdomEvents({ events, now = new Date(), stacked = false }: { events: Ev[]; now?: Date; stacked?: boolean }) {
  const running = events.filter((e) => e.beginAt <= now).sort((a, b) => a.endAt.getTime() - b.endAt.getTime());
  const upcoming = events.filter((e) => e.beginAt > now).sort((a, b) => a.beginAt.getTime() - b.beginAt.getTime());
  const Row = ({ e, at, verb }: { e: Ev; at: Date; verb: string }) => (
    <li className="flex items-center justify-between gap-3 border-t border-line/60 py-2 first:border-t-0">
      <span className="min-w-0">
        <span className="block truncate text-ink">{e.name}</span>
        <span className="block text-xs text-dim">{e.category !== e.name && `${e.category} · `}{formatDateTime(e.beginAt)} → {formatDateTime(e.endAt)}</span>
      </span>
      <span className="shrink-0 text-right text-sm">
        <span className="block text-[10px] uppercase tracking-wider text-dim">{verb}</span>
        <Countdown to={at.toISOString()} compact />
      </span>
    </li>
  );
  return (
    <div className={`grid gap-6 ${stacked ? "" : "md:grid-cols-2"}`}>
      <div>
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><span className="h-2 w-2 animate-pulse rounded-full bg-good" />En cours ({running.length})</h3>
        {running.length === 0 ? <p className="text-sm text-dim">Aucun événement en cours.</p> : <ul>{running.map((e) => <Row key={e.id} e={e} at={e.endAt} verb="se termine dans" />)}</ul>}
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">À venir ({upcoming.length})</h3>
        {upcoming.length === 0 ? <p className="text-sm text-dim">Rien d&apos;annoncé pour l&apos;instant.</p> : <ul>{upcoming.map((e) => <Row key={e.id} e={e} at={e.beginAt} verb="commence dans" />)}</ul>}
      </div>
    </div>
  );
}
