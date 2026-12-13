import { prisma } from "@/lib/db";
import { ingestPlayer, recordRanks } from "@/lib/ingest/ingest";
import { playerObservation } from "@/lib/ingest/schema";
import { boardNames, findBoard, listOf, rankRows, type MightPulseClient, type MpKingdom, type MpPlayerEnvelope, type MpRankRow } from "@/lib/sources/mightpulse";
import { baseToObservation, boardsToRanks, envelopeToObservation } from "@/lib/sources/mightpulse-map";
import { snapshotAlliances } from "./aggregate";
import { recordAllianceSnapshot } from "./alliance-snapshot";
import { SYNC } from "./client";

const KINGDOM_PAGE_SIZE = 96;
const big = (v: number | null | undefined) => (v == null ? null : BigInt(Math.round(v)));

// Même coût par joueur avec ou sans héros/équipement (doc MightPulse) : on prend tout.
const PLAYER_BATCH_INCLUDE = "base,heroes,gov_gear,ranks";

export interface DailyReport {
  kingdoms: number;
  alliances: number;
  players: number;
  ranks: number;
  rosters: number;
  rotated: number;
  leads: number;
  requests: number;
  stoppedForBudget: boolean;
}

/**
 * Synchro quotidienne, par ordre de priorité, dans la limite du quota du jour
 * moins la réserve gardée pour les consultations :
 *   1. tous les royaumes (stats) + top 100 puissance de chacun ;
 *   2. rosters complets des cibles suivies (TrackedTarget) ;
 *   3. les Governor ID découverts par Jeabslist sans fiche (PlayerLead) ;
 *   4. avec ce qui reste : les fiches connues les plus anciennes.
 */
export async function runDaily(client: MightPulseClient, log: (m: string) => void = console.log): Promise<DailyReport> {
  const usage = await client.usage();
  const startRemaining = usage.data.daily.remaining;
  const budget = Math.max(0, startRemaining - SYNC.onDemandReserve);
  // Le compteur qui fait foi est celui de MightPulse (en-tête de chaque réponse) :
  // un lot de 50 joueurs coûte 50 requêtes, un roster une par membre.
  const remaining = () => client.lastRate?.remainingDay ?? startRemaining;
  const spent = () => startRemaining - remaining();
  const canSpend = (n = 1) => remaining() - n >= SYNC.onDemandReserve;
  const report: DailyReport = { kingdoms: 0, alliances: 0, players: 0, ranks: 0, rosters: 0, rotated: 0, leads: 0, requests: 0, stoppedForBudget: false };
  log(`[daily] budget ${budget} requêtes (réserve ${SYNC.onDemandReserve})`);

  // 1. Royaumes
  let useBoards = process.env.MIGHTPULSE_KINGDOM_BOARDS !== "0";
  let boardsChecked = false;
  const kingdoms: MpKingdom[] = [];
  for (let page = 1; page < 500 && canSpend(); page++) {
    // L'API refuse les pages de plus de 96 royaumes (HTTP 422).
    const { data } = await client.kingdoms(page, KINGDOM_PAGE_SIZE);
    const items = listOf<MpKingdom>(data as Record<string, unknown>, "kingdoms", "items", "results");
    kingdoms.push(...items);
    if (items.length < KINGDOM_PAGE_SIZE || (data.pages && page >= data.pages)) break;
  }

  for (const k of kingdoms) {
    if (!canSpend()) {
      report.stoppedForBudget = true;
      break;
    }
    await prisma.kingdom.upsert({
      where: { id: k.kid },
      create: { id: k.kid, name: k.name ?? null, openedAt: k.opened_on ? new Date(k.opened_on) : null },
      update: { name: k.name ?? undefined, openedAt: k.opened_on ? new Date(k.opened_on) : undefined },
    });

    // Une requête par royaume : top 100 joueurs ET classement des alliances
    // (include=boards). Si le format n'est pas celui attendu, on revient au
    // seul classement des joueurs pour le reste de la synchro.
    let rows: MpRankRow[] = [];
    let allianceRows: MpRankRow[] = [];
    let boardsData: unknown = null;
    if (useBoards) {
      try {
        const { data } = await client.kingdomBoards(k.kid, 100);
        boardsData = data;
        const personal = findBoard(data, "personal_power");
        if (!boardsChecked) {
          log(`[daily] tableaux include=boards : ${boardNames(data).join(", ") || "aucun"}`);
          boardsChecked = true;
          if (!personal) useBoards = false;
        }
        rows = personal ?? [];
        allianceRows = findBoard(data, "alliance_power") ?? [];
      } catch (e) {
        log(`[daily] include=boards ${k.kid} : ${(e as Error).message}`);
      }
    }
    if (!useBoards || rows.length === 0) {
      const { data } = await client.kingdomRanks(k.kid, "personal_power", 100);
      rows = rankRows(data, "personal_power");
    }
    const now = new Date();

    // Alliances du royaume : fiche + photographie de puissance.
    const allianceNames = new Map<number, { abbr: string; name: string }>();
    for (const a of allianceRows) {
      if (!a.abbr || a.abbr.length > 8 || a.score == null) continue;
      allianceNames.set(a.aid ?? -1, { abbr: a.abbr, name: a.name || a.abbr });
      const alliance = await prisma.alliance.upsert({
        where: { kingdomId_tag: { kingdomId: k.kid, tag: a.abbr } },
        create: { kingdomId: k.kid, tag: a.abbr, name: a.name || a.abbr },
        update: { name: a.name || a.abbr },
      });
      await recordAllianceSnapshot({ allianceId: alliance.id, capturedAt: now, power: BigInt(Math.round(a.score)), memberCount: 0, source: "MIGHTPULSE" });
      report.alliances++;
    }

    let top100 = 0;
    for (const r of rows) {
      top100 += r.score ?? 0;
      if (!r.governor_id) continue;
      const known = r.aid != null ? allianceNames.get(r.aid) : undefined;
      const tag = r.alliance_abbr ?? known?.abbr;
      const parsed = playerObservation.safeParse(
        baseToObservation(
          {
            uid: r.uid ?? 0,
            governor_id: r.governor_id,
            nick_name: r.nick_name ?? "",
            kid: k.kid,
            power: r.score,
            avatar_url: r.avatar_url,
            // Classement : l'alliance n'y figure pas toujours ; absente = inconnue (on n'efface rien).
            ...(tag ? { alliance: { aid: r.aid ?? 0, abbr: tag, name: known?.name ?? tag } } : {}),
          },
          now,
        ),
      );
      if (parsed.success) {
        await ingestPlayer(parsed.data, "MIGHTPULSE");
        report.players++;
      }
    }

    // Tous les classements du royaume (troupes, recherche, épreuve mystique…) :
    // positions des joueurs connus, et base de la répartition de la puissance.
    if (boardsData) {
      try {
        report.ranks += await recordRanks(boardsToRanks(boardsData, k.kid), now);
      } catch (e) {
        log(`[daily] classements ${k.kid} : ${(e as Error).message}`);
      }
    }

    await prisma.kingdomSnapshot.create({
      data: {
        kingdomId: k.kid,
        totalPower: big(k.power) ?? 0n,
        top100Power: rows.length ? BigInt(Math.round(top100)) : null,
        playerCount: k.player_count ?? 0,
        activePlayers: k.active_7d ?? k.active_players ?? null,
        totalKills: big(k.kills),
        powerGain7d: big(k.power_gain_7d),
        allianceCount: k.alliance_count ?? null,
        source: "MIGHTPULSE",
      },
    });
    report.kingdoms++;
  }

  // 2. Cibles suivies : roster complet (1 requête par membre)
  const targets = await prisma.trackedTarget.findMany({ where: { allianceTag: { not: null } } });
  for (const t of targets) {
    if (!canSpend(100)) {
      report.stoppedForBudget = true;
      break;
    }
    try {
      const { data } = await client.alliance(t.kingdomId, t.allianceTag!, { include: "info,members_base", wait: 30 });
      const info = data.alliance;
      for (const m of data.members ?? []) {
        let parsed;
        try {
          parsed = playerObservation.safeParse(baseToObservation({ ...m, kid: m.kid ?? t.kingdomId, alliance: info ? { aid: info.aid, abbr: info.abbr, name: info.name, flag_url: info.flag_url } : undefined }));
        } catch (e) {
          log(`[daily] membre ignoré ${m.governor_id ?? "?"} : ${(e as Error).message}`);
          continue;
        }
        if (parsed.success) await ingestPlayer(parsed.data, "MIGHTPULSE", { markRefreshed: true });
      }
      report.rosters++;
    } catch (e) {
      log(`[daily] roster ${t.kingdomId}/${t.allianceTag} : ${(e as Error).message}`);
    }
  }

  // 3. Pistes Jeabslist (membres d'alliance encore inconnus), par lots de 50
  while (canSpend(50)) {
    // Grands numéros d'abord : Jeabslist part des petits.
    const leads = await prisma.playerLead.findMany({ orderBy: [{ kingdomId: "desc" }, { id: "desc" }], select: { id: true }, take: 50 });
    if (leads.length === 0) break;
    const ids = leads.map((l) => l.id);
    const { data } = await client.players(ids, { include: PLAYER_BATCH_INCLUDE });
    for (const env of listOf<MpPlayerEnvelope>(data as Record<string, unknown>, "players")) {
      const parsed = parseEnvelope(env, log);
      if (parsed.success) {
        await ingestPlayer(parsed.data, "MIGHTPULSE", { markRefreshed: true });
        report.leads++;
      }
    }
    // Trouvées ou non, les pistes du lot sont consommées.
    await prisma.playerLead.deleteMany({ where: { id: { in: ids } } });
  }

  // 4. Rotation : fiches les plus anciennes, par lots de 50
  while (canSpend(50)) {
    const stale = await prisma.player.findMany({
      where: { OR: [{ refreshedAt: null }, { refreshedAt: { lt: new Date(Date.now() - SYNC.staleMs) } }] },
      orderBy: [{ refreshedAt: { sort: "asc", nulls: "first" } }, { power: { sort: "desc", nulls: "last" } }],
      select: { id: true },
      take: 50,
    });
    if (stale.length === 0) break;
    const { data } = await client.players(stale.map((p) => p.id), { include: PLAYER_BATCH_INCLUDE });
    const seen = new Set<string>();
    for (const env of listOf<MpPlayerEnvelope>(data as Record<string, unknown>, "players")) {
      const parsed = parseEnvelope(env, log);
      if (parsed.success) {
        await ingestPlayer(parsed.data, "MIGHTPULSE", { markRefreshed: true });
        seen.add(parsed.data.playerId);
        report.rotated++;
      }
    }
    // Les introuvables sont marqués pour ne pas boucler dessus aujourd'hui.
    const missing = stale.map((p) => p.id).filter((id) => !seen.has(id));
    if (missing.length) await prisma.player.updateMany({ where: { id: { in: missing } }, data: { refreshedAt: new Date() } });
  }
  if (!canSpend(50)) report.stoppedForBudget = true;

  await snapshotAlliances("MIGHTPULSE");
  report.requests = spent();
  log(`[daily] terminé : ${JSON.stringify(report)}`);
  return report;
}

/** Fiche joueur MightPulse -> observation ; une fiche mal formée est ignorée au lieu d'arrêter toute la synchro. */
function parseEnvelope(env: MpPlayerEnvelope, log: (m: string) => void) {
  try {
    return playerObservation.safeParse(envelopeToObservation(env));
  } catch (e) {
    log(`[daily] fiche ignorée ${env?.governor_id ?? "?"} : ${(e as Error).message}`);
    return { success: false as const };
  }
}

/**
 * Fiches en attente (PlayerLead) avec le quota MightPulse restant au-dessus de
 * `reserve`, en plus de Jeabslist : on part des grands numéros de royaume
 * (Jeabslist part des petits). Le client respecte le quota minute partagé
 * avec le site.
 */
export async function runMightPulseLeads(
  client: MightPulseClient,
  opts: { reserve?: number; maxMs?: number; log?: (m: string) => void } = {},
) {
  const log = opts.log ?? console.log;
  const reserve = opts.reserve ?? SYNC.onDemandReserve;
  const deadline = Date.now() + (opts.maxMs ?? 2 * 3600_000);
  const usage = await client.usage();
  const startRemaining = usage.data.daily.remaining;
  const remaining = () => client.lastRate?.remainingDay ?? startRemaining;
  const canSpend = () => remaining() - 50 >= reserve;
  const r = { batches: 0, players: 0, requests: 0 };
  log(`[mp-leads] budget ${Math.max(0, startRemaining - reserve)} requêtes (réserve ${reserve})`);
  const claimed = new Set<string>();
  let lock: Promise<unknown> = Promise.resolve();
  const claim = (): Promise<string[]> => {
    const job = lock.then(async () => {
      const rows = await prisma.playerLead.findMany({ orderBy: [{ kingdomId: "desc" }, { id: "desc" }], select: { id: true }, take: 50 + claimed.size });
      const ids = rows.map((x) => x.id).filter((id) => !claimed.has(id)).slice(0, 50);
      for (const id of ids) claimed.add(id);
      return ids;
    });
    lock = job.catch(() => undefined);
    return job;
  };
  const stream = async () => {
    while (canSpend() && Date.now() < deadline) {
      const ids = await claim();
      if (!ids.length) return;
      try {
        const { data } = await client.players(ids, { include: PLAYER_BATCH_INCLUDE });
        for (const env of listOf<MpPlayerEnvelope>(data as Record<string, unknown>, "players")) {
          const parsed = parseEnvelope(env, log);
          if (parsed.success) {
            await ingestPlayer(parsed.data, "MIGHTPULSE", { markRefreshed: true });
            r.players++;
          }
        }
        // Trouvées ou non, les pistes du lot sont consommées.
        await prisma.playerLead.deleteMany({ where: { id: { in: ids } } });
        r.batches++;
        if (r.batches % 40 === 0) log(`[mp-leads] ${r.players} joueurs, reste ${remaining()} requêtes`);
      } finally {
        for (const id of ids) claimed.delete(id);
      }
    }
  };
  // Un seul flux : le débit est borné par le quota minute (~300 / min laissés
  // au fond), et deux lots de 50 en vol pourraient mordre sur la marge du site.
  await stream();
  r.requests = startRemaining - remaining();
  return r;
}
