import { getT } from "@/i18n/server";
import { msg } from "@/i18n/translate";

type Ev = { id: string; name: string; category: string; beginAt: Date; endAt: Date };

const DAY = 86_400_000;

/** Familles d'événements : couleur fixe (jamais recyclée), le reste en neutre. */
const FAMILIES: { key: string; label: string; color: string }[] = [
  { key: "Events", label: msg("Événements"), color: "var(--series-a)" },
  { key: "Flamedragon Tyrant", label: "Flamedragon Tyrant", color: "var(--series-b)" },
  { key: "Swordland Summit League", label: "Swordland Summit", color: "var(--series-c)" },
  { key: "Buccaneer Bounty", label: "Buccaneer Bounty", color: "var(--series-d)" },
  { key: "Adventure Stall", label: "Adventure Stall", color: "var(--series-e)" },
];
const OTHER = { key: "*", label: msg("Autres"), color: "#7c879f" };



/** Répartit les événements d'une famille sur le moins de lignes possible (sans chevauchement). */
function lanes(evs: Ev[]): Ev[][] {
  const out: Ev[][] = [];
  for (const e of [...evs].sort((a, b) => a.beginAt.getTime() - b.beginAt.getTime() || b.endAt.getTime() - a.endAt.getTime())) {
    const lane = out.find((l) => l[l.length - 1].endAt <= e.beginAt);
    if (lane) lane.push(e);
    else out.push([e]);
  }
  return out;
}

/**
 * Frise des événements d'un royaume sur deux semaines : une bande par famille,
 * un trait doré pour « maintenant ». Défile horizontalement sur mobile.
 */
export async function EventTimeline({ events, now, days = 14 }: { events: Ev[]; now: Date; days?: number }) {
  const { t: tr, tag } = await getT();
  const fmtDay = new Intl.DateTimeFormat(tag, { weekday: "short", day: "numeric", timeZone: "UTC" });
  const fmtFull = new Intl.DateTimeFormat(tag, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  const start = Math.floor(now.getTime() / DAY) * DAY - DAY; // depuis hier, minuit UTC
  const end = start + days * DAY;
  const pct = (t: number) => ((Math.min(Math.max(t, start), end) - start) / (end - start)) * 100;
  const visible = events.filter((e) => e.endAt.getTime() > start && e.beginAt.getTime() < end);

  const groups = [...FAMILIES, OTHER]
    .map((f) => ({
      ...f,
      rows: lanes(visible.filter((e) => (f === OTHER ? !FAMILIES.some((k) => k.key === e.category) : e.category === f.key))),
    }))
    .filter((g) => g.rows.length > 0);

  const ticks = Array.from({ length: days }, (_, i) => start + i * DAY);
  const nowPct = pct(now.getTime());
  const today = Math.floor(now.getTime() / DAY) * DAY;

  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-1">
      <div className="min-w-[760px]">
        {/* Jours */}
        <div className="grid grid-cols-[9.5rem_1fr] items-end">
          <span />
          <div className="relative flex h-8 border-b border-line">
            {ticks.map((t) => (
              <span key={t} className={`flex-1 border-l border-line-soft pl-1.5 text-[11px] capitalize ${t === today ? "font-semibold text-gold" : "text-dim"}`}>
                {fmtDay.format(t)}
              </span>
            ))}
          </div>
        </div>

        <div className="relative">
          {/* Trait « maintenant » */}
          <div aria-hidden className="pointer-events-none absolute inset-y-0 left-[9.5rem] right-0">
            <div className="absolute inset-y-0 w-px bg-gold shadow-[0_0_8px_var(--gold)]" style={{ left: `${nowPct}%` }}>
              <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-gold" />
            </div>
          </div>

          {groups.map((g) => (
            <div key={g.key} className="grid grid-cols-[9.5rem_1fr] border-b border-line-soft/70 py-2">
              <span className="flex items-start gap-2 pr-3 pt-1 text-xs font-semibold text-ink/90">
                <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: g.color }} aria-hidden />
                {tr(g.label)}
              </span>
              <div className="relative space-y-1.5" style={{ backgroundImage: `repeating-linear-gradient(90deg, transparent 0 calc(100% / ${days} - 1px), #1a244055 calc(100% / ${days} - 1px) calc(100% / ${days}))` }}>
                {g.rows.map((row, i) => (
                  <div key={i} className="relative h-6">
                    {row.map((e) => {
                      const l = pct(e.beginAt.getTime());
                      const w = Math.max(pct(e.endAt.getTime()) - l, 0.8);
                      const running = e.beginAt <= now && e.endAt > now;
                      const done = e.endAt <= now;
                      const label = `${e.name} · ${fmtFull.format(e.beginAt)} → ${fmtFull.format(e.endAt)} UTC`;
                      return (
                        <div
                          key={e.id}
                          title={label}
                          aria-label={label}
                          role="img"
                          className={`group absolute inset-y-0 flex items-center overflow-hidden rounded-md border-l-[3px] px-2 text-[11px] font-medium text-ink transition hover:z-10 hover:brightness-125 ${done ? "opacity-40" : ""}`}
                          style={{
                            left: `${l}%`,
                            width: `calc(${w}% - 2px)`,
                            borderColor: g.color,
                            background: `color-mix(in oklab, ${g.color} ${running ? 34 : 20}%, #0f1628)`,
                          }}
                        >
                          {e.beginAt.getTime() < start && <span className="mr-1 text-dim" aria-hidden>◂</span>}
                          <span className="truncate">{e.name}</span>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-dim">{tr("Heures en UTC · trait doré = maintenant · survole une barre pour ses dates exactes.")}</p>
      </div>
    </div>
  );
}
