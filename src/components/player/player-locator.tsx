"use client";

import Link from "next/link";
import { useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { Countdown } from "@/components/countdown";
import { KingdomMap } from "@/components/kingdom-map";
import { formatDateTime } from "@/lib/format";
import { useLocale, useT } from "@/i18n/client";

export interface PlayerPosition {
  kingdomId: number;
  x: number | null;
  y: number | null;
  coordsAt: string | null;
  shieldEndsAt: string | null;
  burnEndsAt: string | null;
}

/**
 * Trouver un joueur : coordonnées, bouclier, ville en feu, position relue à la
 * demande, et carte live du royaume centrée sur lui (chargée au clic seulement).
 */
export function PlayerLocator({ id, nickname, initial }: { id: string; nickname: string; initial: PlayerPosition }) {
  const t = useT();
  const { tag } = useLocale();
  const [pos, setPos] = useState(initial);
  const [state, setState] = useState<"idle" | "loading" | "live" | "cached" | "error">("idle");
  const [showMap, setShowMap] = useState(false);
  const known = pos.x != null && pos.y != null;

  const refresh = async () => {
    setState("loading");
    try {
      const res = await fetch(`/api/ui/players/${id}/locate`);
      const j = (await res.json()) as { ok: boolean; live?: boolean; position?: PlayerPosition };
      if (!j.ok || !j.position) throw new Error();
      setPos(j.position);
      setState(j.live ? "live" : "cached");
    } catch {
      setState("error");
    }
  };

  const mapHref = known ? `/kingdoms/${pos.kingdomId}/map?x=${pos.x}&y=${pos.y}&p=${encodeURIComponent(nickname)}` : `/kingdoms/${pos.kingdomId}/map`;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="flex items-center gap-4">
          <div className="relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-gold/40 bg-gold/10">
            <span className="absolute inset-0 animate-ping rounded-2xl border border-gold/30" aria-hidden />
            <svg viewBox="0 0 24 24" className="h-8 w-8 text-gold" aria-hidden>
              <path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">{t("Royaume #{id}", { id: pos.kingdomId })}</div>
            {known ? (
              <div className="num text-3xl font-bold text-ink">
                X <span className="text-gold">{pos.x}</span> · Y <span className="text-gold">{pos.y}</span>
              </div>
            ) : (
              <div className="text-lg font-semibold text-dim">{t("Position pas encore connue")}</div>
            )}
            <div className="text-xs text-dim">
              {pos.coordsAt ? t("Relevée le {date}", { date: formatDateTime(new Date(pos.coordsAt), tag) }) : t("Actualise pour la relever.")}
              {state === "live" && <span className="ml-2 font-semibold text-good">· {t("à jour")}</span>}
              {state === "cached" && <span className="ml-2">· {t("dernière position connue (relue il y a moins de 2 min)")}</span>}
              {state === "error" && <span className="ml-2 text-critical">· {t("C2MCore API n'a pas répondu")}</span>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={refresh}
            disabled={state === "loading"}
            className="inline-flex items-center gap-2 rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-bg transition hover:bg-gold-hi disabled:opacity-60"
          >
            {state === "loading" && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-bg/30 border-t-bg" aria-hidden />}
            {t("Actualiser la position")}
          </button>
          {known && <CopyButton text={`X:${pos.x} Y:${pos.y}`} label={t("Copier les coordonnées")} />}
        </div>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        <Status label={t("Bouclier")} icon="🛡️" endsAt={pos.shieldEndsAt} on={t("Actif, se termine dans")} off={t("Aucun bouclier")} />
        <Status label={t("Ville en feu")} icon="🔥" endsAt={pos.burnEndsAt} on={t("En feu encore")} off={t("Pas en feu")} warn />
      </dl>

      {known && (
        <div>
          {!showMap ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-gold/40 bg-gold/5 p-5">
              <div className="min-w-0 flex-1 text-sm text-dim">
                {t("Voir {name} sur la carte live du royaume : territoires des alliances, QG, villes et bâtiments autour de lui.", { name: nickname })}
              </div>
              <button type="button" onClick={() => setShowMap(true)} className="rounded-lg border border-gold/60 px-4 py-2 text-sm font-semibold text-gold transition hover:bg-gold/15">
                {t("Afficher sur la carte live")}
              </button>
              <Link href={mapHref} className="text-sm text-gold hover:underline">{t("Plein écran →")}</Link>
            </div>
          ) : (
            <>
              <KingdomMap kid={pos.kingdomId} target={{ x: pos.x!, y: pos.y!, label: nickname }} />
              <Link href={mapHref} className="mt-2 inline-block text-sm text-gold hover:underline">{t("Ouvrir la carte en plein écran →")}</Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Status({ label, icon, endsAt, on, off, warn }: { label: string; icon: string; endsAt: string | null; on: string; off: string; warn?: boolean }) {
  const t = useT();
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-elev-2/60 px-4 py-3">
      <span className="text-xl" aria-hidden>{icon}</span>
      <div>
        <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">{label}</dt>
        <dd className="text-sm">
          {endsAt ? (
            <span className={warn ? "text-critical" : "text-ink"}>
              {on} <Countdown to={endsAt} compact done={`${off.toLowerCase()} (${t("terminé")})`} />
            </span>
          ) : (
            <span className="text-dim">{off}</span>
          )}
        </dd>
      </div>
    </div>
  );
}
