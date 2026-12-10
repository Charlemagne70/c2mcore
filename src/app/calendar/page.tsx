import Link from "next/link";
import { connection } from "next/server";
import { KingdomEvents } from "@/components/kingdom-events";
import { Milestones } from "@/components/milestones";
import { Card, Empty, PageTitle, td, th, trow } from "@/components/ui";
import { getMilestones } from "@/lib/calendar";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { within } from "@/lib/sync/budget";
import { ensureKingdomEvents, upcomingEvents } from "@/lib/sync/events";

export const metadata = { title: "Calendrier" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ kid?: string }> }) {
  await connection();
  const { kid: raw = "" } = await searchParams;
  const kid = /^\d{1,5}$/.test(raw) ? Number(raw) : null;
  const [milestones, transfers] = await Promise.all([getMilestones(), prisma.transferEvent.findMany({ orderBy: { number: "desc" } })]);
  let events: Awaited<ReturnType<typeof upcomingEvents>> = [];
  let status: string | null = null;
  if (kid) {
    status = await within(ensureKingdomEvents(kid), 8000, "unavailable");
    events = await upcomingEvents(kid);
  }
  const now = new Date();

  return (
    <div className="space-y-6">
      <PageTitle kicker="Agenda" title="Calendrier">
        Comptes à rebours du KvK, des transferts et des événements de ton royaume.
      </PageTitle>

      <Card title="Prochaines échéances">
        <Milestones items={milestones} />
      </Card>

      <Card title={kid ? `Événements du royaume #${kid}` : "Événements d'un royaume"}>
        <form className="mb-4 flex gap-2">
          <input name="kid" defaultValue={raw} inputMode="numeric" placeholder="N° de royaume" aria-label="N° de royaume" className="h-10 w-40 rounded-lg border border-line bg-bg/70 px-3 text-sm placeholder:text-dim focus:border-gold focus:outline-none" />
          <button className="h-10 rounded-lg bg-gold px-4 text-sm font-semibold text-bg hover:brightness-110">Afficher</button>
          {kid && <Link href={`/kingdoms/${kid}`} className="ml-auto self-center text-sm text-gold hover:underline">Fiche du royaume →</Link>}
        </form>
        {!kid ? (
          <p className="text-sm text-dim">Les événements dépendent de l&apos;âge du royaume : choisis le tien.</p>
        ) : status === "unavailable" && events.length === 0 ? (
          <Empty>Calendrier indisponible pour ce royaume pour le moment.</Empty>
        ) : (
          <KingdomEvents events={events} now={now} />
        )}
      </Card>

      <Card title="Événements de transfert">
        {transfers.length === 0 ? <Empty>Pas encore de données de transfert.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr><th className={th}>N°</th><th className={th}>Date</th><th className={th}>Groupes</th><th className={th}>Statut</th></tr></thead>
            <tbody>
              {transfers.map((t) => (
                <tr key={t.number} className={trow}>
                  <td className={`${td} num`}>{t.number}</td>
                  <td className={td}>{formatDate(t.date)}</td>
                  <td className={`${td} num`}>{t.totalGroups ?? "—"}</td>
                  <td className={td}>
                    {t.active && t.windowTo && t.windowTo > now ? <span className="text-good">fenêtre ouverte jusqu&apos;au {formatDate(t.windowTo)}</span>
                      : t.date > now ? <span className="text-gold">à venir{t.announced ? "" : " (estimé)"}</span>
                      : <span className="text-dim">terminé</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
