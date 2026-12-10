import { prisma } from "@/lib/db";
import { ingestPlayer } from "@/lib/ingest/ingest";
import { playerObservation } from "@/lib/ingest/schema";
import { JeabslistError, type JeabslistClient } from "@/lib/sources/jeabslist";
import { jlFindKvkWinner, jlKingdomStat, jlPlayerToObservation } from "@/lib/sources/jeabslist-map";

const big = (v: number | null | undefined) => (v == null ? null : BigInt(Math.round(v)));
const DAY = 86_400_000;

export interface JeabslistDailyReport {
  kingdoms: number;
  alliances: number;
  players: number;
  leads: number;
  kvkWinners: number;
  requests: number;
  stoppedForBudget: boolean;
}

/**
 * Synchro quotidienne Jeabslist (complète MightPulse), dans la limite du
 * quota du jour moins la réserve gardée pour les visiteurs :
 *   1. liste des royaumes depuis les groupes de transfert ;
 *   2. vainqueurs réels des KvK passés (alimente l'Elo sans saisie manuelle) ;
 *   3. rotation des royaumes (les plus anciens d'abord) : alliances avec
 *      puissance et effectifs, top joueurs, et Governor ID de tous les membres
 *      (PlayerLead, que la rotation MightPulse remplit par lots de 50).
 */
export async function runJeabslistDaily(client: JeabslistClient, log: (m: string) => void = console.log): Promise<JeabslistDailyReport> {
  const start = client.counted;
  const report: JeabslistDailyReport = { kingdoms: 0, alliances: 0, players: 0, leads: 0, kvkWinners: 0, requests: 0, stoppedForBudget: false };
  const used = await client.usedToday();
  log(`[jeabslist] ${used} appels déjà utilisés aujourd'hui (limite ${client.limits.perDay}, réserve ${client.limits.reserve})`);

  try {
    await syncKingdomList(client, log);
    report.kvkWinners = await syncKvkWinners(client, log);

    let consecutiveErrors = 0;
    for (;;) {
      const batch = await prisma.kingdom.findMany({
        where: { OR: [{ jeabslistSyncedAt: null }, { jeabslistSyncedAt: { lt: new Date(Date.now() - DAY) } }] },
        orderBy: [{ jeabslistSyncedAt: { sort: "asc", nulls: "first" } }, { id: "asc" }],
        select: { id: true },
        take: 20,
      });
      if (batch.length === 0) break;
      for (const { id } of batch) {
        try {
          const r = await syncKingdom(client, id);
          report.kingdoms++;
          report.alliances += r.alliances;
          report.players += r.players;
          report.leads += r.leads;
          consecutiveErrors = 0;
        } catch (e) {
          if (e instanceof JeabslistError && e.code === "quota") throw e;
          if (e instanceof JeabslistError && e.code === "not_found") {
            await prisma.kingdom.update({ where: { id }, data: { jeabslistSyncedAt: new Date() } });
            continue;
          }
          log(`[jeabslist] royaume ${id} : ${(e as Error).message}`);
          if (++consecutiveErrors >= 10) throw new Error("Jeabslist : 10 erreurs consécutives, synchro interrompue");
        }
      }
    }
  } catch (e) {
    if (!(e instanceof JeabslistError && e.code === "quota")) throw e;
    report.stoppedForBudget = true;
  }

  report.requests = client.counted - start;
  log(`[jeabslist] terminé : ${JSON.stringify(report)}`);
  return report;
}

/** Crée les royaumes listés par les groupes de transfert (une fois par jour). */
async function syncKingdomList(client: JeabslistClient, log: (m: string) => void) {
  const data = await client.transferGroups("background");
  const ids: number[] = [];
  for (const g of data.groups ?? []) {
    const lo = Number(g.min_kingdom);
    const hi = Number(g.max_kingdom);
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < 1 || hi < lo || hi - lo > 5000) continue;
    for (let k = lo; k <= hi; k++) ids.push(k);
  }
  if (ids.length) {
    const { count } = await prisma.kingdom.createMany({ data: ids.map((id) => ({ id })), skipDuplicates: true });
    log(`[jeabslist] ${ids.length} royaumes dans les groupes de transfert (${count} nouveaux)`);
  }
}

/** Lit une fiche royaume et l'ingère. */
export async function syncKingdom(client: JeabslistClient, kid: number) {
  const k = await client.kingdom(kid, "background");
  const now = new Date();
  const out = { alliances: 0, players: 0, leads: 0 };
  await prisma.kingdom.upsert({ where: { id: kid }, create: { id: kid }, update: {} });

  // Alliances : état courant + photographie (puissance, effectifs).
  const names = new Map<string, string>();
  const memberIds = new Map<string, string>(); // Governor ID -> tag
  for (const a of k.alliances ?? []) {
    if (!a.abbr || a.abbr.length > 8) continue;
    names.set(a.abbr, a.name || a.abbr);
    const alliance = await prisma.alliance.upsert({
      where: { kingdomId_tag: { kingdomId: kid, tag: a.abbr } },
      create: { kingdomId: kid, tag: a.abbr, name: a.name || a.abbr },
      update: { name: a.name || a.abbr },
    });
    if (a.power != null) {
      await prisma.allianceSnapshot.create({
        data: { allianceId: alliance.id, capturedAt: now, power: big(a.power)!, memberCount: a.member_count ?? a.member_ids?.length ?? 0, source: "JEABSLIST" },
      });
    }
    for (const m of a.member_ids ?? []) if (/^\d{1,12}$/.test(String(m))) memberIds.set(String(m), a.abbr);
    out.alliances++;
  }

  // Top joueurs : fiches partielles (sans héros), on ne marque pas refreshedAt.
  for (const p of k.top_players ?? []) {
    const parsed = playerObservation.safeParse(jlPlayerToObservation(p, { kingdomId: kid, alliances: names, capturedAt: now }));
    if (parsed.success) {
      await ingestPlayer(parsed.data, "JEABSLIST");
      memberIds.delete(parsed.data.playerId);
      out.players++;
    }
  }

  // Membres encore inconnus -> pistes pour la rotation MightPulse.
  const ids = [...memberIds.keys()];
  for (let i = 0; i < ids.length; i += 1000) {
    const chunk = ids.slice(i, i + 1000);
    const known = new Set((await prisma.player.findMany({ where: { id: { in: chunk } }, select: { id: true } })).map((p) => p.id));
    const fresh = chunk.filter((id) => !known.has(id));
    if (fresh.length) {
      const { count } = await prisma.playerLead.createMany({
        data: fresh.map((id) => ({ id, kingdomId: kid, allianceTag: memberIds.get(id) ?? null, source: "JEABSLIST" as const })),
        skipDuplicates: true,
      });
      out.leads += count;
    }
  }

  // Jeabslist ne donne que la puissance du top 100 : on n'écrit une photo du
  // royaume que si MightPulse (puissance totale) n'en a pas fait de récente,
  // pour ne pas mélanger deux mesures différentes dans la même courbe.
  const recentMp = await prisma.kingdomSnapshot.findFirst({
    where: { kingdomId: kid, source: "MIGHTPULSE", capturedAt: { gt: new Date(Date.now() - 2 * DAY) } },
    select: { id: true },
  });
  const top100 = jlKingdomStat(k, "power");
  if (!recentMp && top100 != null) {
    await prisma.kingdomSnapshot.create({
      data: {
        kingdomId: kid,
        capturedAt: now,
        totalPower: big(top100)!,
        top100Power: big(top100),
        playerCount: k.tracked_players ?? 0,
        totalKills: big(jlKingdomStat(k, "kills")),
        allianceCount: k.alliances?.length ?? null,
        source: "JEABSLIST",
      },
    });
  }

  await prisma.kingdom.update({ where: { id: kid }, data: { jeabslistSyncedAt: now } });
  return out;
}

/**
 * Renseigne le vainqueur des KvK terminés (créés par la synchro MightPulse ou
 * à la main) à partir du palmarès Jeabslist. Un appel par royaume, 50 max.
 */
async function syncKvkWinners(client: JeabslistClient, log: (m: string) => void) {
  const matches = await prisma.kvkMatch.findMany({
    where: {
      winnerKingdomId: null,
      season: { startsAt: { lt: new Date(Date.now() - 2 * DAY), gt: new Date(Date.now() - 180 * DAY) } },
    },
    include: { season: { select: { startsAt: true } } },
    take: 50,
  });
  let filled = 0;
  for (const m of matches) {
    try {
      const record = await client.warRecord(m.kingdomAId, "background");
      const winner = jlFindKvkWinner(record, m.kingdomBId, m.season.startsAt);
      if (winner === m.kingdomAId || winner === m.kingdomBId) {
        await prisma.kvkMatch.update({ where: { id: m.id }, data: { winnerKingdomId: winner } });
        filled++;
      }
    } catch (e) {
      if (e instanceof JeabslistError && e.code === "quota") throw e;
      log(`[jeabslist] KvK ${m.kingdomAId}-${m.kingdomBId} : ${(e as Error).message}`);
    }
  }
  if (matches.length) log(`[jeabslist] KvK : ${filled}/${matches.length} vainqueurs trouvés`);
  return filled;
}
