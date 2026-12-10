import { createHash, randomBytes } from "node:crypto";

/** Jeton aléatoire URL-safe (256 bits par défaut). */
export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

/** Empreinte stockée en base à la place des jetons et clés (jamais le secret lui-même). */
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
