/**
 * Historique KvK et calendrier global : palmarès Jeabslist (anciennes
 * saisons), prochain KvK (pronostic Jeabslist) et événements de transfert.
 */
import { prisma } from "@/lib/db";
import type { JlForecast, JlTransferGroup, JlTransferGroups, JlWarRecord } from "@/lib/sources/jeabslist";

/** Les KvK reviennent tous les 28 jours, pour tous les royaumes en même temps. */
export const KVK_CYCLE_MS = 28 * 86_400_000;

export interface SeasonAnchor {
  number: number;
  battleAt: Date;
}

/** Numéro de saison d'une bataille, à partir d'une saison de référence datée. */
export function seasonNumberFor(battle: Date, anchor: SeasonAnchor): number {
  return anchor.number + Math.round((battle.getTime() - anchor.battleAt.getTime()) / KVK_CYCLE_MS);
}

/** Date de bataille estimée d'une saison (pour les saisons sans date connue). */
export function battleDateFor(season: number, anchor: SeasonAnchor): Date {
  return new Date(anchor.battleAt.getTime() + (season - anchor.number) * KVK_CYCLE_MS);
}

/** Issue vue de l'adversaire : prendre un château <-> le perdre, défendre <-> être repoussé. */
const MIRROR: Record<string, string> = { conquered: "lost", lost: "conquered", defended: "repelled", repelled: "defended" };
export const mirrorOutcome = (o: string | null | undefined) => (o ? (MIRROR[o] ?? o) : null);

/** Saison de référence : la plus récente dont la date de bataille est connue. */
export async function getSeasonAnchor(): Promise<SeasonAnchor | null> {
  const s = await prisma.kvkSeason.findFirst({ where: { battleAt: { not: null } }, orderBy: { number: "desc" } });
  return s?.battleAt ? { number: s.number, battleAt: s.battleAt } : null;
}

/** Prochain KvK (pronostic Jeabslist) : saison, tirage et bataille ; sert aussi de référence. */
export async function saveForecast(f: JlForecast) {
  if (!f.season || !f.next_battle_at) return null;
  const battleAt = new Date(f.next_battle_at * 1000);
  const drawAt = f.draw_expected_at ? new Date(f.draw_expected_at * 1000) : null;
  return prisma.kvkSeason.upsert({
    where: { number: f.season },
    create: { number: f.season, startsAt: drawAt ?? battleAt, drawAt, battleAt },
    update: { drawAt, battleAt },
  });
}

/** Événements de transfert (passés, en cours, annoncés). */
export async function saveTransferEvents(t: JlTransferGroups) {
  let n = 0;
  for (const e of t.events ?? []) {
    const date = new Date(`${e.event_date}T00:00:00Z`);
    if (!Number.isInteger(e.event_number) || Number.isNaN(date.getTime())) continue;
    const windowTo = e.event_number === t.event && t.window?.to ? new Date(`${t.window.to}T00:00:00Z`) : null;
    const data = { date, announced: Boolean(e.is_announced), active: Boolean(e.active), totalGroups: e.total_groups ?? null, ...(windowTo ? { windowTo } : {}) };
    await prisma.transferEvent.upsert({ where: { number: e.event_number }, create: { number: e.event_number, ...data }, update: data });
    n++;
  }
  return n;
}

/** Groupes de l'événement en cours : bornes, plafonds de puissance, palier. */
export async function saveTransferGroups(t: JlTransferGroups) {
  if (!Number.isInteger(t.event)) return 0;
  let n = 0;
  for (const g of t.groups ?? []) {
    if (!Number.isInteger(g.group) || !Number.isInteger(g.min_kingdom) || !Number.isInteger(g.max_kingdom)) continue;
    const cap = (v: number | null | undefined) => (v != null && Number.isFinite(v) && v > 0 ? BigInt(Math.round(v)) : null);
    const data = {
      minKingdom: g.min_kingdom,
      maxKingdom: g.max_kingdom,
      kingdoms: g.kingdoms ?? g.max_kingdom - g.min_kingdom + 1,
      transfers: g.transfers_in ?? null,
      capOrdinary: cap(g.power_cap?.ordinary),
      capLeading: cap(g.power_cap?.leading),
      tier: g.power_cap?.tier ?? null,
      rating: cap(g.rating?.standard_points),
    };
    await prisma.transferGroup.upsert({ where: { event_group: { event: t.event!, group: g.group } }, create: { event: t.event!, group: g.group, ...data }, update: data });
    n++;
  }
  return n;
}

/** Transfer Score des royaumes d'un groupe (un appel par groupe). */
export async function saveTransferScores(event: number, group: number, data: JlTransferGroup) {
  const rows = (data.kingdoms ?? []).filter((k) => Number.isInteger(k.kid) && k.kid > 0);
  const int = (v: number | null | undefined) => (v != null && Number.isFinite(v) ? Math.round(v) : null);
  await prisma.$transaction(
    rows.map((k) => {
      const d = {
        group,
        top100: k.transfer_top100 != null && Number.isFinite(k.transfer_top100) ? BigInt(Math.round(k.transfer_top100)) : null,
        rankGlobal: int(k.transfer_rank100),
        rankGroup: int(k.transfer_group_rank),
        leading: k.leading == null ? null : String(k.leading),
      };
      return prisma.kingdomTransferScore.upsert({ where: { event_kingdomId: { event, kingdomId: k.kid } }, create: { event, kingdomId: k.kid, ...d }, update: d });
    }),
  );
  return rows.length;
}

/**
 * Importe le palmarès KvK d'un royaume : une saison par bataille (numérotée
 * depuis la référence), un match par adversaire, vainqueurs et issue.
 * Renvoie le nombre de matchs créés ou complétés.
 */
export async function importWarRecord(kid: number, record: JlWarRecord, anchor: SeasonAnchor): Promise<number> {
  let n = 0;
  const seasons = new Map<number, number>(); // numéro -> id
  for (const m of record.matches ?? []) {
    const opp = m.opponent_kingdom_id;
    const t = m.ts ? m.ts * 1000 : Date.parse(m.date);
    if (!Number.isInteger(opp) || opp <= 0 || opp === kid || !Number.isFinite(t)) continue;
    const battleAt = new Date(t);
    const number = seasonNumberFor(battleAt, anchor);
    if (number < 1) continue;

    let seasonId = seasons.get(number);
    if (seasonId == null) {
      const s = await prisma.kvkSeason.upsert({
        where: { number },
        create: { number, startsAt: battleAt, battleAt },
        update: {},
      });
      if (!s.battleAt) await prisma.kvkSeason.update({ where: { id: s.id }, data: { battleAt } });
      seasonId = s.id;
      seasons.set(number, seasonId);
    }

    await prisma.kingdom.createMany({ data: [{ id: kid }, { id: opp }], skipDuplicates: true });
    const winner = m.decided && (m.battle_winner === kid || m.battle_winner === opp) ? m.battle_winner : null;
    const prep = m.prep_winner === kid || m.prep_winner === opp ? m.prep_winner : null;
    const existing = await prisma.kvkMatch.findFirst({
      where: { seasonId, OR: [{ kingdomAId: kid, kingdomBId: opp }, { kingdomAId: opp, kingdomBId: kid }] },
    });
    if (existing) {
      const outcome = existing.kingdomAId === kid ? (m.outcome ?? null) : mirrorOutcome(m.outcome);
      await prisma.kvkMatch.update({
        where: { id: existing.id },
        data: {
          ...(winner ? { winnerKingdomId: winner } : {}),
          ...(prep ? { prepWinnerId: prep } : {}),
          ...(outcome ? { outcome } : {}),
          battleAt,
        },
      });
    } else {
      await prisma.kvkMatch.create({
        data: { seasonId, kingdomAId: kid, kingdomBId: opp, winnerKingdomId: winner, prepWinnerId: prep, outcome: m.outcome ?? null, battleAt },
      });
    }
    n++;
  }
  await prisma.kingdom.update({ where: { id: kid }, data: { warRecordSyncedAt: new Date() } });
  return n;
}

/**
 * Palmarès d'un royaume consulté : lu tout de suite s'il ne l'a jamais été
 * (sur la réserve « consultations » de Jeabslist), sinon la rotation s'en charge.
 */
export async function ensureWarRecord(kid: number): Promise<boolean> {
  const { getJeabslist } = await import("./client");
  const jl = getJeabslist();
  if (!jl) return false;
  const k = await prisma.kingdom.findUnique({ where: { id: kid }, select: { warRecordSyncedAt: true } });
  if (!k || k.warRecordSyncedAt) return false;
  const anchor = await getSeasonAnchor();
  if (!anchor) return false;
  try {
    await importWarRecord(kid, await jl.warRecord(kid), anchor);
    return true;
  } catch {
    return false;
  }
}
