import { memo } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { netTransfers } from "@/lib/transfers";
import { makeT, msg, type T } from "@/i18n/translate";

/** Palier de contenu d'un groupe (libellé Jeabslist) en français lisible. */
const KNOWN_TIERS: Record<string, string> = {
  AdvTGResearch: msg("Recherche or vrai avancée"),
  GovCharmRaise: msg("Talismans du gouverneur"),
  WarAcademy: msg("Académie de guerre"),
};

export function tierLabel(tier: string | null | undefined, t: T = makeT({})): string | null {
  if (!tier) return null;
  const gen = tier.match(/^Gen(\d+)$/);
  if (gen) return t("Héros génération {n}", { n: gen[1] });
  const tg = tier.match(/^TG(\d+)$/);
  if (tg) return t("Or vrai {n}", { n: tg[1] });
  return KNOWN_TIERS[tier] ? t(KNOWN_TIERS[tier]) : tier;
}

export interface GroupRow {
  group: number;
  minKingdom: number;
  maxKingdom: number;
  kingdoms: number;
  transfers: number | null;
  capOrdinary: number | null;
  capLeading: number | null;
  tier: string | null;
  /** Note du groupe : base du coût en passes de transfert. */
  rating: number | null;
}

const num = (v: bigint | null) => (v == null ? null : Number(v));

/** Événements et groupes du moment (communs à toutes les pages, mis en cache 10 min). */
export function getTransferContext() {
  return memo("transfer-context", 10 * 60_000, async () => {
    const now = new Date();
    const [events, latest] = await Promise.all([
      prisma.transferEvent.findMany({ orderBy: { number: "asc" } }),
      prisma.transferGroup.findFirst({ orderBy: { event: "desc" }, select: { event: true } }),
    ]);
    const current = events.filter((e) => e.date <= now).at(-1) ?? null;
    const next = events.find((e) => e.date > now) ?? null;
    const groups: GroupRow[] = latest
      ? (await prisma.transferGroup.findMany({ where: { event: latest.event }, orderBy: { group: "asc" } })).map((g) => ({
          group: g.group,
          minKingdom: g.minKingdom,
          maxKingdom: g.maxKingdom,
          kingdoms: g.kingdoms,
          transfers: g.transfers,
          capOrdinary: num(g.capOrdinary),
          capLeading: num(g.capLeading),
          tier: g.tier,
          rating: num(g.rating),
        }))
      : [];
    return {
      event: latest?.event ?? current?.number ?? null,
      current: current && { number: current.number, date: current.date, windowTo: current.windowTo },
      next: next && { number: next.number, date: next.date, announced: next.announced, totalGroups: next.totalGroups },
      groups,
    };
  });
}

export const groupOf = (groups: GroupRow[], kid: number) => groups.find((g) => kid >= g.minKingdom && kid <= g.maxKingdom) ?? null;

/** Fiche « transferts » d'un royaume : groupe, Transfer Score, voisins de groupe et mouvements détectés. */
export async function getKingdomTransfers(kid: number, event: number | null, groups: GroupRow[]) {
  const group = groupOf(groups, kid);
  const [score, top, raw] = await Promise.all([
    event ? prisma.kingdomTransferScore.findUnique({ where: { event_kingdomId: { event, kingdomId: kid } } }) : null,
    event && group
      ? prisma.kingdomTransferScore.findMany({ where: { event, group: group.group, top100: { not: null } }, orderBy: { top100: "desc" }, take: 10 })
      : [],
    prisma.transfer.findMany({
      where: { OR: [{ fromKingdomId: kid }, { toKingdomId: kid }], detectedAt: { gt: new Date(Date.now() - 90 * 86_400_000) } },
      include: { player: { select: { id: true, nickname: true, avatarUrl: true, power: true } } },
      orderBy: { detectedAt: "desc" },
      take: 400,
    }),
  ]);
  const moves = netTransfers(raw);
  const since30 = Date.now() - 30 * 86_400_000;
  const recent = moves.filter((m) => m.detectedAt.getTime() > since30);
  const power = (m: (typeof moves)[number]) => Number(m.powerAtTransfer ?? m.player.power ?? 0n);
  const arrivals = recent.filter((m) => m.toKingdomId === kid);
  const departures = recent.filter((m) => m.fromKingdomId === kid);
  return {
    group,
    score: score && { top100: num(score.top100), rankGlobal: score.rankGlobal, rankGroup: score.rankGroup, leading: score.leading },
    groupTop: top.map((t) => ({ kingdomId: t.kingdomId, top100: num(t.top100), rankGroup: t.rankGroup, leading: t.leading })),
    stats: {
      arrivals: arrivals.length,
      departures: departures.length,
      netPower: arrivals.reduce((s, m) => s + power(m), 0) - departures.reduce((s, m) => s + power(m), 0),
    },
    moves: moves.slice(0, 60),
  };
}
