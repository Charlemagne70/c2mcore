"use client";

import { useActionState } from "react";
import { redeemAction, type RedeemState } from "./actions";
import { useT } from "@/i18n/client";
import { msg } from "@/i18n/translate";

const LABEL: Record<string, [string, string]> = {
  SUCCESS: [msg("✔ Récupéré"), "text-good"],
  ALREADY_REDEEMED: [msg("• Déjà récupéré"), "text-dim"],
  EXPIRED: [msg("✖ Expiré"), "text-critical"],
  INVALID: [msg("✖ Invalide"), "text-critical"],
  ERROR: [msg("⚠ Erreur"), "text-critical"],
};

export function RedeemForm({ defaultCode = "" }: { defaultCode?: string }) {
  const t = useT();
  const [state, action, pending] = useActionState<RedeemState, FormData>(redeemAction, { results: [] });
  const input = "w-full rounded-xl border border-line bg-bg/70 px-3 placeholder:text-dim focus:border-gold focus:outline-none";
  return (
    <div>
      <form action={action} className="space-y-3">
        <input name="code" defaultValue={defaultCode} required placeholder={t("Code cadeau")} aria-label={t("Code cadeau")} className={`${input} h-11 font-mono uppercase`} />
        <textarea name="ids" required rows={5} placeholder={t("Governor ID, un par ligne (30 max) — pratique pour toute l'alliance")} aria-label="Governor ID" className={`${input} py-2 font-mono`} />
        <button disabled={pending} className="h-11 w-full rounded-xl bg-gold font-semibold text-bg disabled:opacity-60">
          {pending ? t("Échange en cours… (≈ 2 s par joueur)") : t("Récupérer pour tous")}
        </button>
      </form>
      {state.error && <p className="mt-3 text-sm text-critical">⚠ {t(state.error)}</p>}
      {state.results.length > 0 && (
        <ul className="mt-4 divide-y divide-line/70 text-sm">
          {state.results.map((r) => (
            <li key={r.playerId} className="flex justify-between py-2">
              <span>{r.nickname ?? r.playerId} <span className="num text-dim">{r.playerId}</span></span>
              <span className={(LABEL[r.status] ?? LABEL.ERROR)[1]} title={r.message}>{t((LABEL[r.status] ?? LABEL.ERROR)[0])}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
