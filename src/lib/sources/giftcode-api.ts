import { createHash } from "node:crypto";
import type { PlayerObservationInput } from "@/lib/ingest/schema";

/**
 * Client de l'API publique du site de codes cadeaux Kingshot.
 *
 * Cette API donne, pour un Governor ID : pseudo, royaume, niveau de château et
 * avatar ; elle sert aussi à échanger un code cadeau. Les requêtes sont signées
 * avec md5(paramètres triés + secret). L'URL et le secret ne sont PAS codés en
 * dur : ils viennent de l'environnement (KS_GIFTCODE_API_URL / KS_GIFTCODE_SECRET)
 * pour pouvoir suivre les changements côté éditeur sans redéployer de code.
 */

export interface GiftcodeApiConfig {
  baseUrl: string;
  secret: string;
  /** Délai minimum entre deux requêtes (l'API limite le débit). */
  minIntervalMs?: number;
}

export function configFromEnv(): GiftcodeApiConfig | null {
  const baseUrl = process.env.KS_GIFTCODE_API_URL;
  const secret = process.env.KS_GIFTCODE_SECRET;
  if (!baseUrl || !secret) return null;
  return { baseUrl: baseUrl.replace(/\/$/, ""), secret, minIntervalMs: 1100 };
}

export function signParams(params: Record<string, string | number>, secret: string) {
  const query = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  const sign = createHash("md5").update(query + secret).digest("hex");
  return { ...params, sign };
}

interface ApiResponse<T> {
  code: number;
  msg: string;
  err_code?: number | string;
  data: T;
}

interface ApiPlayer {
  fid: number;
  nickname: string;
  kid: number;
  stove_lv: number;
  avatar_image?: string;
}

export type RedeemOutcome = "SUCCESS" | "ALREADY_REDEEMED" | "EXPIRED" | "INVALID" | "ERROR";

export class GiftcodeApi {
  private last = 0;
  constructor(private readonly cfg: GiftcodeApiConfig) {}

  private async throttle() {
    const wait = this.last + (this.cfg.minIntervalMs ?? 0) - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.last = Date.now();
  }

  private async post<T>(path: string, params: Record<string, string | number>): Promise<ApiResponse<T>> {
    await this.throttle();
    const body = new URLSearchParams(
      Object.entries(signParams(params, this.cfg.secret)).map(([k, v]) => [k, String(v)]),
    );
    const res = await fetch(`${this.cfg.baseUrl}${path}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!res.ok) throw new Error(`API codes cadeaux : HTTP ${res.status}`);
    return (await res.json()) as ApiResponse<T>;
  }

  /** Infos de base d'un joueur, au format d'observation d'ingestion. */
  async fetchPlayer(playerId: string): Promise<PlayerObservationInput | null> {
    const r = await this.post<ApiPlayer>("/player", { fid: playerId, time: Date.now() });
    if (r.code !== 0 || !r.data) return null;
    return {
      playerId: String(r.data.fid),
      nickname: r.data.nickname,
      kingdomId: r.data.kid,
      castleLevel: r.data.stove_lv,
      avatarUrl: r.data.avatar_image || null,
      capturedAt: new Date(),
    };
  }

  /** Échange un code pour un joueur. Le joueur doit d'abord être « connecté » via /player. */
  async redeem(playerId: string, code: string): Promise<{ outcome: RedeemOutcome; message: string }> {
    const login = await this.post<ApiPlayer>("/player", { fid: playerId, time: Date.now() });
    if (login.code !== 0) return { outcome: "INVALID", message: login.msg };
    const r = await this.post<unknown>("/gift_code", { fid: playerId, cdk: code, time: Date.now() });
    return { outcome: classifyRedeem(r.msg, r.code), message: r.msg };
  }
}

/** Traduit le message de l'API en statut. Les libellés observés sont en anglais. */
export function classifyRedeem(msg: string, code: number): RedeemOutcome {
  const m = msg.toUpperCase();
  if (code === 0 || m.includes("SUCCESS")) return "SUCCESS";
  if (m.includes("RECEIVED") || m.includes("SAME TYPE")) return "ALREADY_REDEEMED";
  if (m.includes("EXPIRED") || m.includes("TIME ERROR")) return "EXPIRED";
  if (m.includes("NOT FOUND") || m.includes("CDK")) return "INVALID";
  return "ERROR";
}
