import { Countdown } from "@/components/countdown";
import { Glyph } from "@/components/glyphs";
import { formatDate, formatDateTime } from "@/lib/format";
import { getT } from "@/i18n/server";

type Season = { number: number; drawAt: Date | null; battleAt: Date | null; startsAt: Date };
type Transfer = { number: number; date: Date; active: boolean; windowTo: Date | null; announced: boolean; totalGroups: number | null };

type State = "done" | "now" | "next";

const shortDate = (d: Date | null, tag: string) => (d ? new Intl.DateTimeFormat(tag, { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" }).format(d) : "—");

function Node({ state, icon, title, when, at, sub }: { state: State; icon: React.ReactNode; title: string; when: string; at?: Date; sub?: string }) {
  return (
    <li className="relative flex flex-col items-center px-2 text-center">
      <span
        className={`relative z-10 grid h-12 w-12 place-items-center rounded-full border-2 ${
          state === "done" ? "border-gold/50 bg-gold/15 text-gold" : state === "now" ? "border-gold bg-gold text-bg shadow-[0_0_24px_-2px_var(--gold)]" : "border-line bg-elev text-dim"
        }`}
      >
        {state === "now" && <span className="absolute inset-0 animate-ping rounded-full border-2 border-gold/60" aria-hidden />}
        {icon}
      </span>
      <span className={`mt-2.5 text-sm font-semibold ${state === "next" ? "text-ink/80" : "text-ink"}`}>{title}</span>
      <span className="text-xs text-dim">{when}</span>
      {at && state !== "done" && <span className="mt-1.5 rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 text-xs font-semibold text-gold-hi"><Countdown to={at.toISOString()} compact /></span>}
      {sub && <span className="mt-1 text-[11px] text-dim">{sub}</span>}
    </li>
  );
}

/** Déroulé d'une saison KvK : tirage → préparation → bataille, avec la position actuelle. */
export async function SeasonTimeline({ season, now }: { season: Season; now: Date }) {
  const { t: tr, tag } = await getT();
  const draw = season.drawAt ?? season.startsAt;
  const battle = season.battleAt;
  const t = now.getTime();
  const phase = battle && t >= battle.getTime() ? 3 : t >= draw.getTime() ? 2 : 1;
  const progress =
    phase === 1 ? 0 : phase === 3 || !battle ? 100 : Math.min(100, ((t - draw.getTime()) / (battle.getTime() - draw.getTime())) * 100);
  const st = (i: number): State => (i < phase ? "done" : i === phase ? "now" : "next");
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-[family-name:var(--font-display)] text-lg font-bold tracking-wide">
          {tr("Saison")} <span className="gold-text">{season.number}</span>
        </h3>
        <span className="text-xs text-dim">
          {phase === 1 ? tr("en attente du tirage des affiches") : phase === 2 ? tr("préparation en cours") : tr("bataille passée")}
        </span>
      </div>
      <div className="relative">
        <div aria-hidden className="absolute left-[16.6%] right-[16.6%] top-6 h-1 -translate-y-1/2 rounded-full bg-line">
          <div className="h-1 rounded-full bg-gradient-to-r from-gold-deep to-gold" style={{ width: `${phase === 1 ? 0 : 50 + progress / 2}%` }} />
        </div>
        <ol className="relative grid grid-cols-3">
          <Node state={st(1)} icon={Glyph.crown("h-5 w-5")} title={tr("Tirage des affiches")} when={formatDateTime(draw, tag)} at={draw} sub={season.drawAt ? tr("estimation") : undefined} />
          <Node state={st(2)} icon={Glyph.hourglass("h-5 w-5")} title={tr("Préparation")} when={battle ? `${formatDate(draw, tag)} → ${formatDate(battle, tag)}` : "—"} sub={tr("points de préparation par jour")} />
          <Node state={st(3)} icon={Glyph.swords("h-5 w-5")} title={tr("Bataille")} when={battle ? formatDateTime(battle, tag) : tr("date inconnue")} at={battle ?? undefined} />
        </ol>
      </div>
    </div>
  );
}

/** Rail des événements de transfert : terminés, fenêtre ouverte, à venir. */
export async function TransferRail({ events, now }: { events: Transfer[]; now: Date }) {
  // Les plus récents : derniers terminés, fenêtre ouverte, à venir.
  const { t, tag } = await getT();
  const sorted = [...events].sort((a, b) => a.number - b.number).slice(-5);
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-2">
      <ol className="relative flex min-w-max gap-0 sm:min-w-0">
        {sorted.map((e, i) => {
          const open = e.active && e.windowTo && e.windowTo > now;
          const upcoming = !open && e.date > now;
          const last = i === sorted.length - 1;
          return (
            <li key={e.number} className="relative min-w-[5.5rem] flex-1 pt-1">
              {!last && <span aria-hidden className={`absolute left-[calc(50%+14px)] right-[calc(-50%+14px)] top-[18px] h-0.5 ${upcoming ? "border-t-2 border-dashed border-line bg-transparent" : "bg-gold/40"}`} />}
              <div className="flex flex-col items-center text-center">
                <span
                  className={`relative grid h-8 w-8 place-items-center rounded-full border-2 text-xs font-bold ${
                    open ? "border-good bg-good/20 text-good" : upcoming ? "border-gold/60 bg-bg text-gold" : "border-gold/30 bg-gold/10 text-gold/70"
                  }`}
                >
                  {open && <span className="absolute inset-0 animate-ping rounded-full border-2 border-good/60" aria-hidden />}
                  {e.number}
                </span>
                <span className={`mt-2 text-xs font-semibold ${upcoming || open ? "text-ink" : "text-dim"}`}>{shortDate(e.date, tag)}</span>
                <span className="text-[11px] text-dim">{e.totalGroups != null ? t("{n} groupes", { n: e.totalGroups }) : "—"}</span>
                <span className={`mt-1 text-[10px] font-semibold uppercase tracking-wider ${open ? "text-good" : upcoming ? "text-gold" : "text-dim/70"}`}>
                  {open ? t("ouverte → {date}", { date: shortDate(e.windowTo, tag) }) : upcoming ? (e.announced ? t("annoncé") : t("estimé")) : t("terminé")}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
