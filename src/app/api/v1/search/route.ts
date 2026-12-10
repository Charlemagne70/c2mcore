import { apiRoute, fail, intParam, ok } from "@/lib/api";
import { prisma } from "@/lib/db";
import { searchPlayers } from "@/lib/queries";
import { within } from "@/lib/sync/budget";
import { ensureFreshPlayer } from "@/lib/sync/refresh";

/**
 * Recherche : pseudo, Governor ID, numéro de royaume, tag ou nom d'alliance.
 * Un Governor ID inconnu est demandé aux sources (MightPulse puis Jeabslist).
 */
export const GET = apiRoute(async (req: Request) => {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 64);
  if (q.length < 2) return fail("bad_request", 400, "Paramètre q requis (2 caractères minimum)");
  const limit = intParam(url, "limit", 20, 100);

  let players = await searchPlayers(q, limit);
  let lookup: string | undefined;
  if (/^\d{6,12}$/.test(q) && !players.some((p) => p.id === q)) {
    lookup = await within(ensureFreshPlayer(q), 20_000, "pending");
    players = await searchPlayers(q, limit);
  }
  const alliances = await prisma.alliance.findMany({
    where: { OR: [{ tag: { equals: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] },
    take: limit,
  });
  return ok({ query: q, ...(lookup ? { lookup } : {}), players, alliances });
});
