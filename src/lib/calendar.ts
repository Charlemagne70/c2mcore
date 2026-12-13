import { prisma } from "@/lib/db";
import { msg, type Vars } from "@/i18n/translate";

export interface Milestone {
  key: string;
  /** Texte français (clé de traduction) et ses variables : afficher avec t(label, vars). */
  label: string;
  vars?: Vars;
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
    out.push({ key: "draw", label: msg("Tirage KvK · saison {n}"), vars: { n: season.number }, at: season.drawAt, hint: msg("annonce des affiches (estimation)"), href: "/kvk" });
  }
  if (season?.battleAt) {
    out.push({ key: "battle", label: msg("Bataille KvK · saison {n}"), vars: { n: season.number }, at: season.battleAt, href: "/kvk" });
  }
  if (activeTransfer?.windowTo) {
    out.push({ key: "window", label: msg("Fin de la fenêtre de transfert {n}"), vars: { n: activeTransfer.number }, at: activeTransfer.windowTo, href: "/transfers" });
  }
  if (nextTransfer) {
    out.push({
      key: "transfer",
      label: msg("Événement de transfert {n}"),
      vars: { n: nextTransfer.number },
      at: nextTransfer.date,
      hint: nextTransfer.announced ? msg("date annoncée") : msg("date estimée"),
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
