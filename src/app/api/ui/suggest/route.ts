import { prisma } from "@/lib/db";
import { uiRoute } from "@/lib/ui-api";

export interface Suggestion {
  type: "player" | "alliance" | "kingdom";
  href: string;
  label: string;
  sub: string;
  avatarUrl?: string | null;
  power?: string | null;
}

/** Suggestions de la recherche instantanée : joueurs, alliances, royaume. */
export const GET = uiRoute(async (req: Request) => {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 40);
  if (q.length < 2) return { q, items: [] };
  const items: Suggestion[] = [];
  const digits = /^\d+$/.test(q);

  if (digits && q.length <= 5) {
    const k = await prisma.kingdom.findUnique({ where: { id: Number(q) }, select: { id: true, name: true } });
    if (k) items.push({ type: "kingdom", href: `/kingdoms/${k.id}`, label: `Royaume #${k.id}`, sub: k.name ?? "Royaume" });
  }

  const [players, alliances] = await Promise.all([
    prisma.player.findMany({
      where: digits ? { id: { startsWith: q } } : { nickname: q.length < 3 ? { startsWith: q, mode: "insensitive" } : { contains: q, mode: "insensitive" } },
      orderBy: { power: { sort: "desc", nulls: "last" } },
      select: { id: true, nickname: true, kingdomId: true, avatarUrl: true, power: true, alliance: { select: { tag: true } } },
      take: 8,
    }),
    digits
      ? []
      : prisma.alliance.findMany({
          where: { OR: [{ tag: { equals: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] },
          select: { id: true, tag: true, name: true, kingdomId: true, snapshots: { orderBy: { capturedAt: "desc" }, take: 1, select: { power: true } } },
          take: 5,
        }),
  ]);

  for (const p of players) {
    items.push({
      type: "player",
      href: `/players/${p.id}`,
      label: `${p.alliance ? `[${p.alliance.tag}] ` : ""}${p.nickname}`,
      sub: `#${p.kingdomId} · ID ${p.id}`,
      avatarUrl: p.avatarUrl,
      power: p.power?.toString() ?? null,
    });
  }
  const exact: Suggestion[] = [];
  for (const a of alliances.sort((x, y) => Number((y.snapshots[0]?.power ?? 0n) - (x.snapshots[0]?.power ?? 0n)))) {
    const item: Suggestion = { type: "alliance", href: `/alliances/${a.id}`, label: `[${a.tag}] ${a.name}`, sub: `Alliance · #${a.kingdomId}`, power: a.snapshots[0]?.power?.toString() ?? null };
    // Tag exact (« SPA ») : l'alliance passe avant les joueurs.
    if (a.tag.toLowerCase() === q.toLowerCase()) exact.push(item);
    else items.push(item);
  }
  return { q, items: [...items.filter((i) => i.type === "kingdom"), ...exact, ...items.filter((i) => i.type !== "kingdom")] };
});
