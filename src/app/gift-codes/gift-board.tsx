"use client";

import { useState, useSyncExternalStore } from "react";
import { Countdown } from "@/components/countdown";
import { useT } from "@/i18n/client";
import { msg, type T } from "@/i18n/translate";

export interface GiftCodeItem {
  code: string;
  rewards: string | null;
  expiresAt: string | null;
  createdAt: string;
}

const OFFICIAL = "https://ks-giftcode.centurygame.com/";
const DONE_KEY = "c2m:gift-redeemed";
const ID_KEY = "c2m:governor-id";
const EVENT = "c2m:gift";

// Mémoire locale (ce navigateur seulement) : codes déjà récupérés et Governor ID.
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
};
const readRaw = (k: string) => {
  try {
    return localStorage.getItem(k) ?? "";
  } catch {
    return "";
  }
};
const write = (k: string, v: string) => {
  try {
    if (v) localStorage.setItem(k, v);
    else localStorage.removeItem(k);
    window.dispatchEvent(new Event(EVENT));
  } catch {
    /* navigation privée */
  }
};

function useDone(): Set<string> {
  const raw = useSyncExternalStore(subscribe, () => readRaw(DONE_KEY), () => "");
  return new Set(raw ? raw.split(",") : []);
}
function toggleDone(code: string, done: Set<string>) {
  const next = new Set(done);
  if (next.has(code)) next.delete(code);
  else next.add(code);
  write(DONE_KEY, [...next].join(","));
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function Rewards({ text, big = false }: { text: string | null; big?: boolean }) {
  const t = useT();
  if (!text) return <p className={`text-dim ${big ? "text-sm" : "text-xs"}`}>{t("Récompenses non précisées")}</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {text.split(/,\s*/).filter(Boolean).map((r) => (
        <li key={r} className={`rounded-full border border-gold/25 bg-gold/[0.07] text-ink/90 ${big ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-[11px]"}`}>{r}</li>
      ))}
    </ul>
  );
}

function CopyOpen({ code, big = false }: { code: string; big?: boolean }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "copied">("idle");
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={async () => {
          if (await copy(code)) {
            setState("copied");
            setTimeout(() => setState("idle"), 1500);
          }
        }}
        className={`rounded-xl border font-semibold transition ${state === "copied" ? "border-good/60 text-good" : "border-gold/50 text-gold hover:bg-gold/10"} ${big ? "px-5 py-3 text-sm" : "px-3 py-1.5 text-xs"}`}
      >
        {state === "copied" ? t("Copié ✓") : t("Copier")}
      </button>
      <button
        type="button"
        onClick={async () => {
          await copy(code);
          window.open(OFFICIAL, "_blank", "noopener");
        }}
        className={`btn-gold rounded-xl ${big ? "px-5 py-3 text-sm" : "px-3 py-1.5 text-xs"}`}
      >
        {t("Copier et échanger ↗")}
      </button>
    </div>
  );
}

function ago(iso: string, now: number, t: T) {
  const d = Math.floor((now - Date.parse(iso)) / 86_400_000);
  return d <= 0 ? t("aujourd'hui") : d === 1 ? t("hier") : t("il y a {n} j", { n: d });
}

/** Tableau des codes cadeaux : ticket du dernier code, suivi « récupéré », Governor ID mémorisé. */
export function GiftBoard({ codes, now }: { codes: GiftCodeItem[]; now: number }) {
  const t = useT();
  const done = useDone();
  const govId = useSyncExternalStore(subscribe, () => readRaw(ID_KEY), () => "");
  const [idDraft, setIdDraft] = useState<string | null>(null);
  const [allCopied, setAllCopied] = useState(false);
  const [idCopied, setIdCopied] = useState(false);

  const todo = codes.filter((c) => !done.has(c.code));
  const [hero, ...rest] = codes;
  const isNew = (c: GiftCodeItem) => now - Date.parse(c.createdAt) < 3 * 86_400_000;
  const soon = (c: GiftCodeItem) => c.expiresAt != null && Date.parse(c.expiresAt) - now < 7 * 86_400_000;

  return (
    <div className="space-y-6">
      {hero && (
        <section className="relative overflow-hidden rounded-3xl border border-gold/40 bg-gradient-to-br from-[#2a2010] via-elev to-[#0d1426] p-6 shadow-[0_0_60px_-24px_var(--gold)] sm:p-8">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-gold/15 blur-3xl" />
          {/* Perforations du ticket */}
          <div aria-hidden className="absolute inset-y-0 left-[68%] hidden border-l-2 border-dashed border-gold/25 lg:block" />
          <div className="relative grid gap-6 lg:grid-cols-[68%_1fr] lg:gap-10">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em]">
                <span className="text-gold">{t("Dernier code")}</span>
                {isNew(hero) && <span className="rounded-full bg-good/15 px-2 py-0.5 text-good">{t("Nouveau")}</span>}
                {done.has(hero.code) && <span className="rounded-full bg-line px-2 py-0.5 text-dim">✓ {t("déjà récupéré")}</span>}
              </div>
              <p className="mt-3 break-all font-mono text-3xl font-black tracking-wider text-gold-hi sm:text-5xl">{hero.code}</p>
              <div className="mt-4"><Rewards text={hero.rewards} big /></div>
              <div className="mt-6"><CopyOpen code={hero.code} big /></div>
            </div>
            <div className="flex flex-col justify-center gap-3 text-sm">
              <p className="text-dim">{t("Ajouté")} <span className="text-ink">{ago(hero.createdAt, now, t)}</span></p>
              {hero.expiresAt ? (
                <p className={soon(hero) ? "text-critical" : "text-dim"}>
                  {t("Expire dans")} <span className="font-semibold"><Countdown to={hero.expiresAt} compact /></span>
                </p>
              ) : (
                <p className="text-dim">{t("Date d'expiration inconnue")}</p>
              )}
              <label className="mt-2 flex cursor-pointer items-center gap-2 text-ink">
                <input type="checkbox" checked={done.has(hero.code)} onChange={() => toggleDone(hero.code, done)} className="h-4 w-4 accent-[var(--gold)]" />
                {t("Je l'ai récupéré")}
              </label>
            </div>
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <section aria-labelledby="codes-title" className="panel px-5 py-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="codes-title" className="font-[family-name:var(--font-display)] text-lg font-bold tracking-wide">
              {t("Codes actifs")} <span className="num text-dim">({codes.length})</span>
            </h2>
            <div className="flex items-center gap-3 text-xs">
              <span className={todo.length ? "font-semibold text-gold" : "text-good"}>
                {todo.length ? t("{n} à récupérer", { n: todo.length }) : `✓ ${t("tout est récupéré")}`}
              </span>
              {todo.length > 1 && (
                <button
                  onClick={async () => {
                    if (await copy(todo.map((c) => c.code).join("\n"))) {
                      setAllCopied(true);
                      setTimeout(() => setAllCopied(false), 1500);
                    }
                  }}
                  className="rounded-lg border border-line px-2.5 py-1 text-dim hover:border-gold hover:text-gold"
                >
                  {allCopied ? t("Copiés ✓") : t("Copier les codes à récupérer")}
                </button>
              )}
            </div>
          </div>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {[hero, ...rest].filter(Boolean).map((c) => {
              const got = done.has(c.code);
              return (
                <li key={c.code} className={`tile flex flex-col gap-3 p-4 transition ${got ? "opacity-55" : ""} ${soon(c) && !got ? "border-critical/40" : ""}`}>
                  <div className="flex items-start justify-between gap-2">
                    <span className={`break-all font-mono text-base font-bold tracking-wide ${got ? "text-dim line-through" : "text-gold-hi"}`}>{c.code}</span>
                    <span className="flex shrink-0 gap-1">
                      {isNew(c) && <span className="rounded-full bg-good/15 px-2 py-0.5 text-[10px] font-bold uppercase text-good">{t("Nouveau")}</span>}
                      {soon(c) && <span className="rounded-full bg-critical/15 px-2 py-0.5 text-[10px] font-bold uppercase text-critical">{t("Expire bientôt")}</span>}
                    </span>
                  </div>
                  <div className="flex-1"><Rewards text={c.rewards} /></div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-dim">
                    <span>{c.expiresAt ? <>{t("Expire dans")} <Countdown to={c.expiresAt} compact /></> : <>{t("Ajouté")} {ago(c.createdAt, now, t)}</>}</span>
                    <label className="flex cursor-pointer items-center gap-1.5 text-ink/90">
                      <input type="checkbox" checked={got} onChange={() => toggleDone(c.code, done)} className="h-3.5 w-3.5 accent-[var(--gold)]" />
                      {t("Récupéré")}
                    </label>
                  </div>
                  {!got && <CopyOpen code={c.code} />}
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[11px] text-dim">{t("Les cases « récupéré » sont gardées dans ce navigateur uniquement.")}</p>
        </section>

        <aside className="space-y-4">
          <section className="panel px-5 py-5">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">{t("Mon Governor ID")}</h2>
            {govId && idDraft == null ? (
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="num font-mono text-xl font-bold text-ink">{govId}</span>
                <span className="flex gap-1.5">
                  <button
                    onClick={async () => {
                      if (await copy(govId)) {
                        setIdCopied(true);
                        setTimeout(() => setIdCopied(false), 1500);
                      }
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${idCopied ? "border-good/60 text-good" : "border-gold/50 text-gold hover:bg-gold/10"}`}
                  >
                    {idCopied ? t("Copié ✓") : t("Copier")}
                  </button>
                  <button onClick={() => setIdDraft(govId)} className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-dim hover:text-ink">{t("Modifier")}</button>
                </span>
              </div>
            ) : (
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = (idDraft ?? "").replace(/\D/g, "");
                  if (v.length >= 6) {
                    write(ID_KEY, v);
                    setIdDraft(null);
                  }
                }}
              >
                <input value={idDraft ?? ""} onChange={(e) => setIdDraft(e.target.value)} inputMode="numeric" placeholder={t("ex. 21932762")} aria-label="Governor ID" className="num h-10 min-w-0 flex-1 rounded-lg border border-line bg-bg/70 px-3 font-mono placeholder:text-dim focus:border-gold focus:outline-none" />
                <button className="btn-gold h-10 rounded-lg px-3 text-sm">OK</button>
              </form>
            )}
            <p className="mt-2 text-[11px] text-dim">{t("Gardé dans ce navigateur pour le recopier d'un clic sur le site officiel.")}</p>
          </section>

          <section className="panel px-5 py-5">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">{t("Échanger un code en 3 étapes")}</h2>
            <ol className="mt-3 space-y-3 text-sm">
              {[
                [msg("Copie ton Governor ID"), msg("Dans le jeu : avatar en haut à gauche, sous ton pseudo.")],
                [msg("« Copier et échanger »"), msg("Le code est copié et le site officiel s'ouvre.")],
                [msg("Colle ID puis code"), msg("Valide : la récompense arrive dans ta boîte aux lettres en jeu.")],
              ].map(([title, d], i) => (
                <li key={title} className="flex gap-3">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gold/15 text-xs font-bold text-gold">{i + 1}</span>
                  <span><span className="font-semibold text-ink">{t(title)}</span><br /><span className="text-xs text-dim">{t(d)}</span></span>
                </li>
              ))}
            </ol>
            <a href={OFFICIAL} target="_blank" rel="noopener" className="mt-4 inline-block text-xs text-gold hover:underline">{t("Ouvrir le site officiel ↗")}</a>
          </section>
        </aside>
      </div>
    </div>
  );
}
