import { prisma } from "@/lib/db";
import { recordAllianceSnapshot } from "./alliance-snapshot";
import { ingestPlayer } from "@/lib/ingest/ingest";
import { playerObservation } from "@/lib/ingest/schema";
import { JeabslistError, type JeabslistClient, type JlTransferGroups } from "@/lib/sources/jeabslist";
import { jlKingdomStat, jlPlayerToObservation } from "@/lib/sources/jeabslist-map";
import { getSeasonAnchor, importWarRecord, saveForecast, saveTransferEvents, saveTransferGroups, saveTransferScores } from "./history";

const big = (v: number | null | undefined) => (v == null ? null : BigInt(Math.round(v)));
const DAY = 86_400_000;

export interface JeabslistDailyReport {
  kingdoms: number;
  alliances: number;
  players: number;
  leads: number;
  warRecords: number;
  kvkMatches: number;
  requests: number;
  stoppedForBudget: boolean;
}

/**
 * Synchro quotidienne Jeabslist (complète MightPulse), dans la limite du
 * quota du jour moins la réserve gardée pour les visiteurs :
 *   1. liste des royaumes depuis les groupes de transfert ;
 *   2. prochain KvK (tirage, bataille) ;
 *   3. palmarès KvK (JEABSLIST_WAR_PER_DAY royaumes, 350 par défaut) :
 *      historique des saisons, vainqueurs réels (Elo sans saisie manuelle) ;
 *   4. rotation des royaumes (les plus anciens d'abord) : alliances avec
 *      puissance et effectifs, top joueurs, et Governor ID de tous les membres
 *      (PlayerLead, que la rotation MightPulse remplit par lots de 50).
 */
export async function runJeabslistDaily(client: JeabslistClient, log: (m: string) => void = console.log): Promise<JeabslistDailyReport> {
  const start = client.counted;
  const report: JeabslistDailyReport = { kingdoms: 0, alliances: 0, players: 0, leads: 0, warRecords: 0, kvkMatches: 0, requests: 0, stoppedForBudget: false };
  const used = await client.usedToday();
  log(`[jeabslist] ${used} appels déjà utilisés aujourd'hui (limite ${client.limits.perDay}, réserve ${client.limits.reserve})`);

  try {
    await syncKingdomList(client, log);
    await saveForecast(await client.forecast(1, "background"));
    const war = await syncWarRecords(client, Number(process.env.JEABSLIST_WAR_PER_DAY) || 350, log);
    report.warRecords = war.kingdoms;
    report.kvkMatches = war.matches;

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
  await saveTransferEvents(data);
  await syncTransferGroups(client, data, log);
}

/** Groupes de transfert de l'événement en cours et Transfer Score de chaque royaume (1 appel par groupe). */
export async function syncTransferGroups(client: JeabslistClient, data: JlTransferGroups, log: (m: string) => void) {
  const groups = await saveTransferGroups(data);
  if (!groups || !data.event) return;
  let kingdoms = 0;
  for (const g of data.groups ?? []) {
    try {
      kingdoms += await saveTransferScores(data.event, g.group, await client.transferGroup(g.group, "background"));
    } catch (e) {
      if (e instanceof JeabslistError && e.code === "quota") throw e;
      log(`[jeabslist] groupe de transfert ${g.group} : ${(e as Error).message}`);
    }
  }
  log(`[jeabslist] transferts : ${groups} groupes, Transfer Score de ${kingdoms} royaumes`);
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
      await recordAllianceSnapshot({ allianceId: alliance.id, capturedAt: now, power: big(a.power)!, memberCount: a.member_count ?? a.member_ids?.length ?? 0, source: "JEABSLIST" });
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
 * Palmarès KvK : royaumes jamais lus d'abord, puis ceux lus avant la
 * dernière bataille (pour en connaître le vainqueur).
 */
async function syncWarRecords(client: JeabslistClient, max: number, log: (m: string) => void) {
  const anchor = await getSeasonAnchor();
  if (!anchor) {
    log("[jeabslist] historique KvK : pas de saison de référence datée, import reporté");
    return { kingdoms: 0, matches: 0 };
  }
  const lastBattle = await prisma.kvkSeason.findFirst({ where: { battleAt: { lt: new Date() } }, orderBy: { battleAt: "desc" } });
  // Après une bataille, on attend un jour que les résultats soient publiés.
  const staleBefore = lastBattle?.battleAt ? new Date(lastBattle.battleAt.getTime() + DAY) : new Date(0);
  const targets = await prisma.kingdom.findMany({
    where: { OR: [{ warRecordSyncedAt: null }, ...(staleBefore < new Date() ? [{ warRecordSyncedAt: { lt: staleBefore } }] : [])] },
    orderBy: [{ warRecordSyncedAt: { sort: "asc", nulls: "first" } }, { id: "asc" }],
    select: { id: true },
    take: max,
  });
  const out = { kingdoms: 0, matches: 0 };
  for (const { id } of targets) {
    try {
      out.matches += await importWarRecord(id, await client.warRecord(id, "background"), anchor);
      out.kingdoms++;
    } catch (e) {
      if (e instanceof JeabslistError && e.code === "quota") throw e;
      if (e instanceof JeabslistError && e.code === "not_found") {
        await prisma.kingdom.update({ where: { id }, data: { warRecordSyncedAt: new Date() } });
        continue;
      }
      log(`[jeabslist] palmarès ${id} : ${(e as Error).message}`);
    }
  }
  log(`[jeabslist] historique KvK : ${out.kingdoms} royaumes, ${out.matches} matchs`);
  return out;
}
