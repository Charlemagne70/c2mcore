"use server";

import { revalidatePath } from "next/cache";
import { createApiKey, revokeApiKey } from "@/lib/auth/apikey";
import { getCurrentUser } from "@/lib/auth/session";
import { msg } from "@/i18n/translate";

export type CreateKeyState = { key?: string; error?: string };

export async function createKeyAction(_prev: CreateKeyState, form: FormData): Promise<CreateKeyState> {
  const user = await getCurrentUser();
  if (!user) return { error: msg("Connecte-toi d'abord.") };
  if (user.effectiveTier !== "PREMIUM") return { error: msg("Les clés API sont réservées aux comptes Premium.") };
  try {
    const key = await createApiKey(user.id, String(form.get("name") ?? ""));
    revalidatePath("/account");
    return { key };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function revokeKeyAction(form: FormData) {
  const user = await getCurrentUser();
  if (!user) return;
  await revokeApiKey(user.id, String(form.get("id") ?? ""));
  revalidatePath("/account");
}
