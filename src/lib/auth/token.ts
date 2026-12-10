import { timingSafeEqual } from "node:crypto";

/** Vérifie un en-tête `Authorization: Bearer <token>` contre une variable d'environnement. */
export function hasBearer(req: Request, envName: "ADMIN_TOKEN" | "INGEST_TOKEN"): boolean {
  const expected = process.env[envName];
  if (!expected || expected.length < 16) return false;
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const unauthorized = () => Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
