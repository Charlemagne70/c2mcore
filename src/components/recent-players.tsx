"use client";

import { useT } from "@/i18n/client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { Avatar } from "@/components/icons";
import { formatPower } from "@/lib/format";

export interface RecentPlayer {
  id: string;
  nickname: string;
  avatarUrl: string | null;
  kingdomId: number;
  power: number | null;
}

const KEY = "c2m:recent-players";
const MAX = 6;
const EVENT = "c2m:recent";

// Instantané figé tant que le stockage ne change pas (exigé par useSyncExternalStore).
let cacheRaw: string | null = null;
let cache: RecentPlayer[] = [];
function read(): RecentPlayer[] {
  const raw = localStorage.getItem(KEY);
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    try {
      cache = raw ? (JSON.parse(raw) as RecentPlayer[]).slice(0, MAX) : [];
    } catch {
      cache = [];
    }
  }
  return cache;
}
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
};
const EMPTY: RecentPlayer[] = [];

/** À placer sur une fiche joueur : la mémorise dans ce navigateur (rien n'est envoyé au serveur). */
export function TrackVisit({ player }: { player: RecentPlayer }) {
  useEffect(() => {
    try {
      const list = [player, ...read().filter((p) => p.id !== player.id)].slice(0, MAX);
      localStorage.setItem(KEY, JSON.stringify(list));
      window.dispatchEvent(new Event(EVENT));
    } catch {
      /* stockage indisponible (navigation privée) : sans conséquence */
    }
  }, [player]);
  return null;
}

/** Bande des fiches récemment ouvertes dans ce navigateur ; rien si aucune. */
export function RecentPlayers() {
  const list = useSyncExternalStore(subscribe, read, () => EMPTY);
  const t = useT();
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="recent-title" className="animate-rise">
      <div className="mb-2.5 flex items-center justify-between">
        <h2 id="recent-title" className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">{t("Récemment consultés")}</h2>
        <button
          type="button"
          onClick={() => {
            localStorage.removeItem(KEY);
            window.dispatchEvent(new Event(EVENT));
          }}
          className="text-[11px] text-dim hover:text-ink"
        >
          {t("Effacer")}
        </button>
      </div>
      <ul className="-mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1">
        {list.map((p) => (
          <li key={p.id} className="snap-start">
            <Link href={`/players/${p.id}`} className="tile group flex w-56 items-center gap-3 px-3 py-2.5">
              <Avatar src={p.avatarUrl} name={p.nickname} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink group-hover:text-gold">{p.nickname}</span>
                <span className="num block text-xs text-dim">#{p.kingdomId}{p.power != null && ` · ${formatPower(p.power)}`}</span>
              </span>
              <span className="text-dim transition-transform group-hover:translate-x-0.5 group-hover:text-gold" aria-hidden>→</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
