"use client";

import { useLocale, useT } from "@/i18n/client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Glyph } from "@/components/glyphs";
import { VERDICT } from "@/components/kvk/war-room";
import { setMyKingdom, useMyKingdom } from "@/components/my-kingdom";
import { formatPercent, formatPower } from "@/lib/format";
import type { Verdict } from "@/lib/kvk/history";

interface Row { id: number; power: number; top100: number | null; gain: number | null; pct: number | null; rank: number; prevRank: number | null; games: number; wins: number }
interface WarRoom {
  ok: boolean;
  me: Row | null;
  record: { games: number; wins: number; streak: number } | null;
  current: { season: number; opponent: number | null; verdict: Verdict | null; prob: number | null; winner: number | null } | null;
}

/** Bloc « Ton royaume » de l'accueil, d'après le royaume mémorisé dans ce navigateur. */
export function MyKingdomHome() {
  const kid = useMyKingdom();
  const t = useT();
  const { tag } = useLocale();
  const [data, setData] = useState<{ kid: number; room: WarRoom | null } | null>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (!kid) return;
    let alive = true;
    fetch(`/api/ui/kvk/kingdom/${kid}`)
      .then((r) => r.json() as Promise<WarRoom>)
      .then((room) => alive && setData({ kid, room: room.ok ? room : null }))
      .catch(() => alive && setData({ kid, room: null }));
    return () => {
      alive = false;
    };
  }, [kid]);

  if (!kid) {
    return (
      <section className="panel flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-gold/40 bg-gold/10 text-gold">{Glyph.castle("h-5 w-5")}</span>
          <div>
            <p className="font-semibold text-ink">{t("Suis ton royaume")}</p>
            <p className="text-xs text-dim">{t("Rang, progression et KvK de ton royaume dès l'accueil. Mémorisé seulement dans ce navigateur.")}</p>
          </div>
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(draft.replace(/\D/g, ""));
            if (n > 0) setMyKingdom(n);
          }}
        >
          <label className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-gold">#</span>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} inputMode="numeric" placeholder={t("N° de royaume")} aria-label={t("N° de ton royaume")}
              className="num h-10 w-36 rounded-lg border border-line bg-bg/70 pl-7 pr-3 text-sm placeholder:text-dim focus:border-gold focus:outline-none" />
          </label>
          <button className="btn-gold h-10 rounded-lg px-4 text-sm">{t("Suivre")}</button>
        </form>
      </section>
    );
  }

  const room = data?.kid === kid ? data.room : undefined;
  const me = room?.me ?? null;
  const cur = room?.current ?? null;
  const v = cur?.verdict ? VERDICT[cur.verdict] : null;
  const moved = me?.prevRank != null ? me.prevRank - me.rank : 0;
  const links: [string, string][] = [
    [`/kvk?k=${kid}#salle`, t("Salle de guerre")],
    [`/atelier?kid=${kid}`, t("Atelier KvK")],
    [`/calendar?kid=${kid}`, t("Calendrier")],
    [`/transfers?kid=${kid}`, t("Transferts")],
  ];

  return (
    <section aria-labelledby="my-kd" className="panel relative overflow-hidden px-5 py-4">
      <div aria-hidden className="pointer-events-none absolute inset-x-8 -top-px h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="my-kd" className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
          ★ {t("Ton royaume")}
          <Link href={`/kingdoms/${kid}`} className="num rounded-md border border-gold/40 bg-gold/10 px-1.5 py-0.5 text-xs tracking-normal hover:bg-gold/20">#{kid}</Link>
        </h2>
        <button type="button" onClick={() => setMyKingdom(null)} className="text-xs text-dim hover:text-gold">{t("Changer")}</button>
      </div>

      {room === undefined ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-busy>
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-elev-2/60" />)}
        </div>
      ) : !me ? (
        <p className="mt-3 text-sm text-dim">{t("Pas encore de données pour ce royaume.")}</p>
      ) : (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label={t("Rang")} value={`#${me.rank}`} hint={moved ? `${moved > 0 ? "▲" : "▼"} ${Math.abs(moved) > 1 ? t("{n} places", { n: Math.abs(moved) }) : t("{n} place", { n: Math.abs(moved) })}` : t("stable")} tone={moved > 0 ? "text-good" : moved < 0 ? "text-critical" : "text-dim"} />
          <Stat label={t("Puissance")} value={formatPower(me.power)} hint={me.top100 != null ? t("top 100 : {p}", { p: formatPower(me.top100) }) : null} />
          <Stat label={t("Sur 7 jours")} value={me.gain != null ? `${me.gain >= 0 ? "+" : ""}${formatPower(me.gain)}` : "—"} hint={me.pct != null ? `${me.pct >= 0 ? "+" : ""}${formatPercent(me.pct, 1, tag)}` : null} tone={me.gain != null && me.gain < 0 ? "text-critical" : "text-good"} />
          <Stat
            label={cur ? t("KvK · saison {n}", { n: cur.season }) : "KvK"}
            value={cur?.opponent ? `vs #${cur.opponent}` : "—"}
            hint={v ? t(v.label) : cur?.prob != null ? t("{n} % de chances", { n: Math.round(cur.prob * 100) }) : room?.record ? t("{w} victoires / {g}", { w: room.record.wins, g: room.record.games }) : null}
            tone={v ? (v.win ? "text-good" : "text-critical") : "text-dim"}
          />
        </dl>
      )}

      <nav aria-label={t("Raccourcis de ton royaume")} className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-0.5 text-xs sm:mx-0 sm:px-0">
        {links.map(([href, label]) => (
          <Link key={href} href={href} className="shrink-0 rounded-full border border-line bg-bg/40 px-3 py-1 text-dim transition hover:border-gold/60 hover:text-gold">{label} →</Link>
        ))}
      </nav>
    </section>
  );
}

function Stat({ label, value, hint, tone = "text-dim" }: { label: string; value: string; hint?: string | null; tone?: string }) {
  return (
    <div className="rounded-xl border border-line/70 bg-bg/40 px-3 py-2">
      <dt className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-dim">{label}</dt>
      <dd className="num truncate text-lg font-bold text-ink">{value}</dd>
      {hint && <dd className={`truncate text-[11px] ${tone}`}>{hint}</dd>}
    </div>
  );
}
