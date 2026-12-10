"use server";

import { revalidatePath } from "next/cache";
import { setTierInput, setUserTier } from "@/lib/auth/admin";
import { getCurrentUser } from "@/lib/auth/session";

export async function setTierAction(form: FormData) {
  const me = await getCurrentUser();
  if (!me?.isAdmin) return;
  const parsed = setTierInput.safeParse({ user: form.get("user"), tier: form.get("tier"), days: form.get("days") || undefined });
  if (parsed.success) await setUserTier(parsed.data);
  revalidatePath("/admin");
}
