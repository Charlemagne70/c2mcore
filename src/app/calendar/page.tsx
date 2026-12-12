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

export const metadata = { title: "Calendrier" };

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

  return (
    <div className="space-y-6">
      <PageTitle kicker="Agenda" title="Calendrier">
        Comptes à rebours du KvK, des transferts et des événements de ton royaume.
      </PageTitle>

      <Card title="Prochaines échéances">
        <Milestones items={milestones} />
      </Card>

      <Card
        title={kid ? `Événements du royaume #${kid}` : "Événements de ton royaume"}
        action={kid ? <Link href={`/kingdoms/${kid}`} className="text-xs text-gold">Fiche du royaume →</Link> : undefined}
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <KingdomPicker key={kid ?? 0} current={kid} />
          {kid && events.length > 0 && (
            <span className="flex items-center gap-3 text-xs text-dim">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 animate-pulse rounded-full bg-good" />{running} en cours</span>
              <span>{events.length - running} à venir</span>
            </span>
          )}
        </div>
        {!kid ? (
          <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-dim">
            Les événements dépendent de l&apos;âge du royaume : entre son numéro, il sera retenu pour tes prochaines visites.
          </p>
        ) : status === "unavailable" && events.length === 0 ? (
          <Empty>Calendrier indisponible pour ce royaume pour le moment.</Empty>
        ) : events.length === 0 ? (
          <Empty>Aucun événement annoncé sur les 30 prochains jours.</Empty>
        ) : (
          <>
            <EventTimeline events={events} now={now} />
            <details className="group mt-5 rounded-xl border border-line bg-bg/30">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-ink/90 hover:text-gold">
                Vue liste avec comptes à rebours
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
        <Card title="KvK" action={<Link href="/kvk" className="text-xs text-gold">Affiches et pronostics →</Link>}>
          {season ? <SeasonTimeline season={season} now={now} /> : <Empty>Pas encore de saison KvK connue.</Empty>}
        </Card>
        <Card title="Événements de transfert" action={<Link href="/transfers" className="text-xs text-gold">Transferts →</Link>}>
          {transfers.length === 0 ? <Empty>Pas encore de données de transfert.</Empty> : <TransferRail events={transfers} now={now} />}
        </Card>
      </div>
    </div>
  );
}
