"use client";

import { useActionState } from "react";
import { createKeyAction, type CreateKeyState } from "./actions";
import { useT } from "@/i18n/client";

export function KeyCreator() {
  const t = useT();
  const [state, action, pending] = useActionState<CreateKeyState, FormData>(createKeyAction, {});
  return (
    <div className="space-y-3">
      <form action={action} className="flex flex-wrap gap-2">
        <input
          name="name"
          maxLength={40}
          placeholder={t("Nom de la clé (ex. bot d'alliance)")}
          className="h-10 flex-1 rounded-lg border border-line bg-bg/70 px-3 text-sm placeholder:text-dim focus:border-gold focus:outline-none"
        />
        <button disabled={pending} className="h-10 rounded-lg bg-gold px-4 text-sm font-semibold text-bg hover:brightness-110 disabled:opacity-60">
          {pending ? t("Création…") : t("Créer une clé")}
        </button>
      </form>
      {state.error && <p className="text-sm text-critical">{t(state.error)}</p>}
      {state.key && (
        <div className="rounded-lg border border-gold/50 bg-gold/10 p-3 text-sm">
          <p className="mb-2 font-semibold text-gold">{t("Copie ta clé maintenant : elle ne sera plus affichée.")}</p>
          <code className="block select-all break-all rounded bg-bg/80 px-2 py-1.5 font-mono text-ink">{state.key}</code>
        </div>
      )}
    </div>
  );
}
