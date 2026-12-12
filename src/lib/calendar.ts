import { prisma } from "@/lib/db";

export interface Milestone {
  key: string;
  label: string;
  at: Date;
  hint?: string;
  href?: string;
}

/** Prochaines échéances globales : KvK (tirage, bataille), fenêtre et événements de transfert. */
export async function getMilestones(now = new Date()): Promise<Milestone[]> {
  const [season, activeTransfer, nextTransfer] = await Promise.all([
    prisma.kvkSeason.findFirst({ where: { battleAt: { gt: now } }, orderBy: { battleAt: "asc" } }),
    prisma.transferEvent.findFirst({ where: { active: true, windowTo: { gt: now } }, orderBy: { number: "desc" } }),
    prisma.transferEvent.findFirst({ where: { date: { gt: now } }, orderBy: { date: "asc" } }),
  ]);
  const out: Milestone[] = [];
  if (season?.drawAt && season.drawAt > now) {
    out.push({ key: "draw", label: `Tirage KvK · saison ${season.number}`, at: season.drawAt, hint: "annonce des affiches (estimation)", href: "/kvk" });
  }
  if (season?.battleAt) {
    out.push({ key: "battle", label: `Bataille KvK · saison ${season.number}`, at: season.battleAt, href: "/kvk" });
  }
  if (activeTransfer?.windowTo) {
    out.push({ key: "window", label: `Fin de la fenêtre de transfert ${activeTransfer.number}`, at: activeTransfer.windowTo, href: "/transfers" });
  }
  if (nextTransfer) {
    out.push({
      key: "transfer",
      label: `Événement de transfert ${nextTransfer.number}`,
      at: nextTransfer.date,
      hint: nextTransfer.announced ? "date annoncée" : "date estimée",
      href: "/transfers",
    });
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** Prochaine saison KvK (bataille à venir), ou la dernière si aucune n'est annoncée. */
export async function getCurrentSeasonPlan(now = new Date()) {
  return (
    (await prisma.kvkSeason.findFirst({ where: { battleAt: { gt: now } }, orderBy: { battleAt: "asc" } })) ??
    (await prisma.kvkSeason.findFirst({ orderBy: { number: "desc" } }))
  );
}
