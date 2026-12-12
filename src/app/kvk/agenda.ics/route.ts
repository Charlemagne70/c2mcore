import { connection } from "next/server";
import { prisma } from "@/lib/db";

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/[,;\\]/g, (c) => `\\${c}`);

/** Agenda .ics des prochaines échéances KvK (tirage, bataille), à importer dans un calendrier. */
export async function GET(req: Request) {
  await connection();
  const now = new Date();
  const seasons = await prisma.kvkSeason.findMany({ where: { battleAt: { gt: now } }, orderBy: { battleAt: "asc" }, take: 2 });
  // Derrière le proxy, req.url est l'adresse interne : on reprend l'hôte public.
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  const origin = host && !host.startsWith("0.0.0.0") ? `${proto}://${host}` : new URL(req.url).origin;
  const events: string[] = [];
  for (const s of seasons) {
    const items: [string, Date | null, number][] = [
      [`Tirage KvK · saison ${s.number}`, s.drawAt, 60],
      [`Bataille KvK · saison ${s.number}`, s.battleAt, 120],
    ];
    for (const [title, at, minutes] of items) {
      if (!at || at <= now) continue;
      events.push(
        [
          "BEGIN:VEVENT",
          `UID:kvk-${s.number}-${at.getTime()}@c2mcore`,
          `DTSTAMP:${stamp(now)}`,
          `DTSTART:${stamp(at)}`,
          `DTEND:${stamp(new Date(at.getTime() + minutes * 60_000))}`,
          `SUMMARY:${esc(title)}`,
          `URL:${origin}/kvk`,
          "BEGIN:VALARM",
          "TRIGGER:-PT1H",
          "ACTION:DISPLAY",
          `DESCRIPTION:${esc(title)} dans 1 heure`,
          "END:VALARM",
          "END:VEVENT",
        ].join("\r\n"),
      );
    }
  }
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//C2M Core//KvK//FR", "CALSCALE:GREGORIAN", "X-WR-CALNAME:KvK · C2M Core", ...events, "END:VCALENDAR", ""].join("\r\n");
  return new Response(body, {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="kvk.ics"', "cache-control": "public, max-age=600" },
  });
}
