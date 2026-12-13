"use server";

import { prisma } from "@/lib/db";
import { ingestPlayer } from "@/lib/ingest/ingest";
import { playerObservation } from "@/lib/ingest/schema";
import { GiftcodeApi, configFromEnv } from "@/lib/sources/giftcode-api";
import { msg } from "@/i18n/translate";

export interface RedeemState {
  results: { playerId: string; nickname?: string; status: string; message: string }[];
  error?: string;
}

const MAX_IDS = 30;

/** Échange un code pour une liste de Governor ID, via le site officiel des codes. */
export async function redeemAction(_prev: RedeemState, form: FormData): Promise<RedeemState> {
  const cfg = configFromEnv();
  if (!cfg) return { results: [], error: msg("L'échange de codes n'est pas configuré sur ce serveur.") };
  const code = String(form.get("code") ?? "").trim();
  const ids = Array.from(new Set(String(form.get("ids") ?? "").match(/\d{6,12}/g) ?? [])).slice(0, MAX_IDS);
  if (!code || ids.length === 0) return { results: [], error: msg("Indique un code et au moins un Governor ID.") };

  await prisma.giftCode.upsert({ where: { code }, create: { code }, update: {} });
  const api = new GiftcodeApi(cfg);
  const results: RedeemState["results"] = [];
  for (const id of ids) {
    try {
      const info = await api.fetchPlayer(id);
      if (!info) {
        results.push({ playerId: id, status: "INVALID", message: "Governor ID inconnu" });
        continue;
      }
      await ingestPlayer(playerObservation.parse(info), "GIFTCODE_API");
      const r = await api.redeem(id, code);
      await prisma.giftRedemption.upsert({
        where: { playerId_code: { playerId: id, code } },
        create: { playerId: id, code, status: r.outcome, message: r.message },
        update: { status: r.outcome, message: r.message, redeemedAt: new Date() },
      });
      results.push({ playerId: id, nickname: info.nickname, status: r.outcome, message: r.message });
    } catch (e) {
      results.push({ playerId: id, status: "ERROR", message: (e as Error).message });
    }
  }
  return { results };
}
