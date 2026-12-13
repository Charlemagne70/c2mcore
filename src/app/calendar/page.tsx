import Link from "next/link";
import { connection } from "next/server";
import { EventTimeline } from "@/components/event-timeline";
import { KingdomEvents } from "@/components/kingdom-events";
import { Milestones } from "@/components/milestones";
import { KingdomPicker } from "@/components/my-kingdom";
import { SeasonTimeline, TransferRail } from "@/components/season-timeline";
import { Card, Empty, PageTitle } from "@/components/ui";
import { getCurrentSeasonPlan, getMilestones } from "@/lib/calendar";
import { prisma } from "@/lib/db";
import { within } from "@/lib/sync/budget";
import { ensureKingdomEvents, upcomingEvents } from "@/lib/sync/events";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Calendrier") };
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ kid?: string }> }) {
  await connection();
  const { kid: raw = "" } = await searchParams;
  const kid = /^\d{1,5}$/.test(raw) && Number(raw) > 0 ? Number(raw) : null;
  const now = new Date();
  const [milestones, transfers, season] = await Promise.all([
    getMilestones(now),
    prisma.transferEvent.findMany({ orderBy: { number: "desc" } }),
    getCurrentSeasonPlan(now),
  ]);
  let events: Awaited<ReturnType<typeof upcomingEvents>> = [];
  let status: string | null = null;
  if (kid) {
    status = await within(ensureKingdomEvents(kid), 8000, "unavailable");
    events = await upcomingEvents(kid);
  }
  const running = events.filter((e) => e.beginAt <= now).length;
  const { t } = await getT();

  return (
    <div className="space-y-6">
      <PageTitle kicker={t("Agenda")} title={t("Calendrier")}>
        {t("Comptes à rebours du KvK, des transferts et des événements de ton royaume.")}
      </PageTitle>

      <Card title={t("Prochaines échéances")}>
        <Milestones items={milestones} />
      </Card>

      <Card
        title={kid ? t("Événements du royaume #{id}", { id: kid }) : t("Événements de ton royaume")}
        action={kid ? <Link href={`/kingdoms/${kid}`} className="text-xs text-gold">{t("Fiche du royaume →")}</Link> : undefined}
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <KingdomPicker key={kid ?? 0} current={kid} />
          {kid && events.length > 0 && (
            <span className="flex items-center gap-3 text-xs text-dim">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 animate-pulse rounded-full bg-good" />{t("{n} en cours", { n: running })}</span>
              <span>{t("{n} à venir", { n: events.length - running })}</span>
            </span>
          )}
        </div>
        {!kid ? (
          <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-dim">
            {t("Les événements dépendent de l'âge du royaume : entre son numéro, il sera retenu pour tes prochaines visites.")}
          </p>
        ) : status === "unavailable" && events.length === 0 ? (
          <Empty>{t("Calendrier indisponible pour ce royaume pour le moment.")}</Empty>
        ) : events.length === 0 ? (
          <Empty>{t("Aucun événement annoncé sur les 30 prochains jours.")}</Empty>
        ) : (
          <>
            <EventTimeline events={events} now={now} />
            <details className="group mt-5 rounded-xl border border-line bg-bg/30">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-ink/90 hover:text-gold">
                {t("Vue liste avec comptes à rebours")}
                <span className="text-dim transition-transform group-open:rotate-180" aria-hidden>▾</span>
              </summary>
              <div className="border-t border-line px-4 py-4">
                <KingdomEvents events={events} now={now} />
              </div>
            </details>
          </>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="KvK" action={<Link href="/kvk" className="text-xs text-gold">{t("Affiches et pronostics →")}</Link>}>
          {season ? <SeasonTimeline season={season} now={now} /> : <Empty>{t("Pas encore de saison KvK connue.")}</Empty>}
        </Card>
        <Card title={t("Événements de transfert")} action={<Link href="/transfers" className="text-xs text-gold">{t("Transferts →")}</Link>}>
          {transfers.length === 0 ? <Empty>{t("Pas encore de données de transfert.")}</Empty> : <TransferRail events={transfers} now={now} />}
        </Card>
      </div>
    </div>
  );
}
