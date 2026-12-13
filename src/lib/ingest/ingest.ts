import { memo } from "@/lib/cache";
import { prisma } from "@/lib/db";
import type { DataSource } from "@/generated/prisma/client";
import type { Prisma } from "@/generated/prisma/client";
import type { GearObservation, HeroObservation, PlayerObservation, RankObservation } from "./schema";
import { detectTransfer } from "./transfers";

/**
 * Transaction rejouée en cas de conflit d'écriture ou d'interblocage (P2034) :
 * plusieurs fiches enregistrées en même temps touchent les mêmes héros,
 * alliances ou royaumes. Passager, un nouvel essai suffit.
 */
export async function withTxRetry<T>(fn: () => Promise<T>, tries = 4): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      const code = (e as { code?: unknown })?.code;
      const msg = e instanceof Error ? e.message : "";
      const conflict = code === "P2034" || /write conflict|deadlock/i.test(msg);
      if (!conflict || attempt >= tries) throw e;
      await new Promise((r) => setTimeout(r, 50 * attempt + Math.random() * 100));
    }
  }
}

export interface IngestResult {
  playerId: string;
  created: boolean;
  transfer: { from: number; to: number } | null;
  renamed: { from: string; to: string } | null;
}

/**
 * Point d'entrée unique de toutes les données joueur : met à jour l'état
 * courant, ajoute un snapshot, et détecte transferts et changements de pseudo.
 */
export async function ingestPlayer(
  obs: PlayerObservation,
  source: DataSource,
  opts: { markRefreshed?: boolean } = {},
): Promise<IngestResult> {
  const capturedAt = obs.capturedAt ?? new Date();

  return withTxRetry(() => prisma.$transaction(async (tx) => {
    await tx.kingdom.upsert({ where: { id: obs.kingdomId }, create: { id: obs.kingdomId }, update: {} });

    let allianceId: string | null = null;
    if (obs.alliance) {
      const alliance = await tx.alliance.upsert({
        where: { kingdomId_tag: { kingdomId: obs.kingdomId, tag: obs.alliance.tag } },
        create: { kingdomId: obs.kingdomId, tag: obs.alliance.tag, name: obs.alliance.name, flagUrl: obs.alliance.flagUrl ?? null },
        update: { name: obs.alliance.name, ...(obs.alliance.flagUrl ? { flagUrl: obs.alliance.flagUrl } : {}) },
      });
      allianceId = alliance.id;
    }

    const existing = await tx.player.findUnique({ where: { id: obs.playerId } });
    const lastSnapshot = await tx.playerSnapshot.findFirst({
      where: { playerId: obs.playerId },
      orderBy: { capturedAt: "desc" },
      select: { kingdomId: true, capturedAt: true, source: true, nickname: true, power: true, kills: true, allianceId: true },
    });
    // Fiche périmée rejouée par la source : même royaume et même puissance qu'un
    // relevé antérieur au dernier, alors que le joueur est ailleurs depuis. Sans
    // ce garde-fou, chaque synchro créerait un faux aller-retour de transfert.
    if (lastSnapshot && obs.power != null && obs.kingdomId !== lastSnapshot.kingdomId) {
      const replay = await tx.playerSnapshot.findFirst({
        where: { playerId: obs.playerId, kingdomId: obs.kingdomId, power: obs.power, capturedAt: { lt: lastSnapshot.capturedAt } },
        select: { id: true },
      });
      if (replay) return { playerId: obs.playerId, created: false, transfer: null, renamed: null };
    }
    const isLatest = !lastSnapshot || capturedAt >= lastSnapshot.capturedAt;
    // Héros et équipement ne viennent que de certaines sources : on les compare
    // aux observations de la même source, sinon une fiche plus récente mais sans
    // héros (ex. Jeabslist) empêcherait d'enregistrer ceux de MightPulse.
    const detailed = Boolean(obs.heroes?.length || obs.gear?.length);
    const lastSameSource = detailed
      ? await tx.playerSnapshot.findFirst({
          where: { playerId: obs.playerId, source },
          orderBy: { capturedAt: "desc" },
          select: { capturedAt: true },
        })
      : null;
    const isLatestDetail = isLatest || !lastSameSource || capturedAt >= lastSameSource.capturedAt;

    const current = {
      nickname: obs.nickname,
      kingdomId: obs.kingdomId,
      // Une source sans alliance (ex. API codes cadeaux) ne doit pas effacer
      // l'alliance connue : on ne la touche que si l'observation la fournit.
      ...(obs.alliance !== undefined ? { allianceId } : {}),
      ...(obs.avatarUrl ? { avatarUrl: obs.avatarUrl } : {}),
      ...(obs.castleLevel ? { castleLevel: obs.castleLevel } : {}),
      ...(obs.power != null ? { power: obs.power } : {}),
      ...(obs.kills != null ? { kills: obs.kills } : {}),
      lastSeenAt: capturedAt,
      ...(opts.markRefreshed ? { refreshedAt: capturedAt } : {}),
    };

    if (!existing) {
      await tx.player.create({ data: { id: obs.playerId, ...current, allianceId } });
    } else if (isLatest) {
      await tx.player.update({ where: { id: obs.playerId }, data: current });
    }

    // Profil complet (VIP, rang d'alliance, position, bouclier) : seules certaines
    // sources le donnent, donc on le compare à sa propre date, pas au dernier relevé
    // toutes sources confondues (un historique Jeabslist plus récent le bloquerait).
    const profile = {
      ...(obs.vip != null ? { vip: obs.vip } : {}),
      ...(obs.allianceRank != null ? { allianceRank: obs.allianceRank } : {}),
      ...(obs.lastActiveAt != null ? { lastActiveAt: obs.lastActiveAt } : {}),
      ...(obs.shieldEndsAt !== undefined ? { shieldEndsAt: obs.shieldEndsAt } : {}),
      ...(obs.burnEndsAt !== undefined ? { burnEndsAt: obs.burnEndsAt } : {}),
    };
    const hasCoords = obs.x != null && obs.y != null;
    const newerProfile = !existing?.coordsAt || capturedAt >= existing.coordsAt;
    if (newerProfile && (hasCoords || Object.keys(profile).length)) {
      await tx.player.update({
        where: { id: obs.playerId },
        data: { ...profile, ...(hasCoords ? { x: obs.x!, y: obs.y!, coordsAt: capturedAt } : {}) },
      });
    }

    if (obs.ranks?.length) {
      await recordRanks(obs.ranks.map((r) => ({ ...r, playerId: obs.playerId, kingdomId: obs.kingdomId })), capturedAt, tx);
    }

    // Pas de relevé en double : même source, rien de changé et moins de 20 h depuis
    // le précédent (synchro relancée, joueur présent dans plusieurs classements…).
    const snapAlliance = obs.alliance !== undefined ? allianceId : (existing?.allianceId ?? null);
    const duplicate = isSnapshotDuplicate(lastSnapshot, { capturedAt, source, kingdomId: obs.kingdomId, nickname: obs.nickname, power: obs.power, kills: obs.kills, allianceId: snapAlliance });
    if (!duplicate) await tx.playerSnapshot.create({
      data: {
        playerId: obs.playerId,
        capturedAt,
        nickname: obs.nickname,
        kingdomId: obs.kingdomId,
        allianceId: snapAlliance,
        castleLevel: obs.castleLevel ?? null,
        power: obs.power ?? null,
        kills: obs.kills ?? null,
        deaths: obs.deaths ?? null,
        troopPower: obs.troopPower ?? null,
        heroPower: obs.heroPower ?? null,
        buildingPower: obs.buildingPower ?? null,
        researchPower: obs.researchPower ?? null,
        gearPower: obs.gearPower ?? null,
        charmPower: obs.charmPower ?? null,
        petPower: obs.petPower ?? null,
        source,
      },
    });

    let transfer: IngestResult["transfer"] = null;
    const t = detectTransfer(lastSnapshot, { kingdomId: obs.kingdomId, capturedAt });
    // Retour au royaume de départ moins de 48 h après un transfert : impossible
    // dans le jeu (fenêtre et délai), c'était une fiche périmée. Les deux s'annulent.
    const undo = t
      ? await tx.transfer.findFirst({
          where: {
            playerId: obs.playerId,
            fromKingdomId: t.toKingdomId,
            toKingdomId: t.fromKingdomId,
            detectedAt: { gt: new Date(t.detectedAt.getTime() - 48 * 3600_000) },
          },
          orderBy: { detectedAt: "desc" },
          select: { id: true },
        })
      : null;
    if (t && undo) {
      await tx.transfer.delete({ where: { id: undo.id } });
    } else if (t) {
      await tx.transfer.create({
        data: {
          playerId: obs.playerId,
          fromKingdomId: t.fromKingdomId,
          toKingdomId: t.toKingdomId,
          detectedAt: t.detectedAt,
          powerAtTransfer: obs.power ?? existing?.power ?? null,
        },
      });
      transfer = { from: t.fromKingdomId, to: t.toKingdomId };
    }

    let renamed: IngestResult["renamed"] = null;
    if (existing && isLatest && existing.nickname !== obs.nickname) {
      await tx.playerNameChange.create({
        data: { playerId: obs.playerId, oldName: existing.nickname, newName: obs.nickname, detectedAt: capturedAt },
      });
      renamed = { from: existing.nickname, to: obs.nickname };
    }

    if (isLatestDetail && obs.heroes) await upsertHeroes(tx, obs.playerId, obs.heroes);

    if (isLatestDetail && obs.gear) await upsertGovGear(tx, obs.playerId, obs.gear);
    if (obs.govGearHidden !== undefined || obs.gear?.length) {
      const known = existing?.govGearAt;
      if (!known || capturedAt >= known) {
        await tx.player.update({
          where: { id: obs.playerId },
          data: {
            govGearHidden: obs.govGearHidden ?? false,
            govGearAt: capturedAt,
            ...(obs.gear?.length ? { govGearSource: "live", govGearReportAt: null } : {}),
          },
        });
      }
    }

    return { playerId: obs.playerId, created: !existing, transfer, renamed };
  }));
}

/**
 * Héros nommés par icône (gardé 10 min). Une source qui ne connaît pas le nom
 * crée un héros provisoire « hero-<id du jeu> » : on le rattache au héros nommé
 * de même icône, sinon le même héros existerait deux fois.
 */
const namedByIcon = () =>
  memo("heroes-by-icon", 10 * 60_000, async () => {
    const rows = await prisma.hero.findMany({ where: { NOT: { id: { startsWith: "hero-" } }, iconUrl: { not: null } }, select: { id: true, iconUrl: true } });
    return new Map(rows.map((r) => [r.iconUrl!, r.id]));
  });

async function resolveHeroIds(heroes: HeroObservation[]): Promise<HeroObservation[]> {
  if (!heroes.some((h) => h.heroId.startsWith("hero-"))) return heroes;
  const byIcon = await namedByIcon();
  const out = heroes.map((h) => {
    const named = h.heroId.startsWith("hero-") && h.iconUrl ? byIcon.get(h.iconUrl) : undefined;
    return named ? { ...h, heroId: named, name: undefined } : h;
  });
  // Deux entrées pour le même héros après rattachement : on garde la première.
  return out.filter((h, i) => out.findIndex((x) => x.heroId === h.heroId) === i);
}

/** Équipe actuelle d'un joueur : un héros sorti de l'équipe n'y figure plus. */
async function upsertHeroes(tx: Prisma.TransactionClient, playerId: string, raw: HeroObservation[]) {
  // Ordre fixe : deux transactions verrouillent les héros dans le même ordre.
  const heroes = (await resolveHeroIds(raw)).sort((a, b) => (a.heroId < b.heroId ? -1 : a.heroId > b.heroId ? 1 : 0));
  await tx.playerHero.deleteMany({ where: { playerId, heroId: { notIn: heroes.map((h) => h.heroId) } } });
  for (const h of heroes) {
    await tx.hero.upsert({
      where: { id: h.heroId },
      create: { id: h.heroId, name: h.name ?? h.heroId, rarity: h.rarity ?? "unknown", iconUrl: h.iconUrl ?? null },
      update: {
        ...(h.name ? { name: h.name } : {}),
        ...(h.rarity ? { rarity: h.rarity } : {}),
        ...(h.iconUrl ? { iconUrl: h.iconUrl } : {}),
      },
    });
    await tx.playerHero.upsert({
      where: { playerId_heroId: { playerId, heroId: h.heroId } },
      create: { playerId, heroId: h.heroId, level: h.level, stars: h.stars, power: h.power ?? null, ...heroDetail(h) },
      // Détails absents : on garde ceux déjà connus.
      update: { level: h.level, stars: h.stars, power: h.power ?? null, ...heroDetail(h) },
    });
  }
}

/**
 * Héros et équipement seuls (relecture dédiée) : pas de relevé de puissance,
 * le joueur doit déjà exister. Marque la date de relecture même sans héros
 * (équipe masquée), pour ne pas la retenter à chaque passage.
 */
/** Origine de l'équipement du gouverneur : profil lu en direct ou rapport de combat partagé. */
export interface GovGearMeta {
  source: "live" | "battle_report";
  /** Date du rapport de combat (source battle_report). */
  reportAt?: Date | null;
}

export async function saveHeroGear(
  playerId: string,
  heroes: HeroObservation[],
  at = new Date(),
  govGear: GearObservation[] = [],
  meta: GovGearMeta = { source: "live" },
): Promise<boolean> {
  return withTxRetry(() => prisma.$transaction(async (tx) => {
    const p = await tx.player.findUnique({ where: { id: playerId }, select: { id: true, govGearSource: true, govGearAt: true, govGearReportAt: true } });
    if (!p) return false;
    if (heroes.length) await upsertHeroes(tx, playerId, heroes);
    let gov = {};
    if (govGear.length && meta.source === "live") {
      await upsertGovGear(tx, playerId, govGear);
      gov = { govGearHidden: false, govGearAt: at, govGearSource: "live", govGearReportAt: null };
    } else if (govGear.length) {
      const reportAt = meta.reportAt ?? at;
      // Un rapport ne remplace pas un profil lu plus récemment, ni un rapport plus récent.
      const newerLive = p.govGearSource === "live" && p.govGearAt && p.govGearAt > reportAt;
      const newerReport = p.govGearSource === "battle_report" && p.govGearReportAt && p.govGearReportAt > reportAt;
      if (!newerLive && !newerReport) {
        await upsertGovGear(tx, playerId, govGear);
        gov = { govGearSource: "battle_report", govGearReportAt: reportAt };
      }
    }
    await tx.player.update({ where: { id: playerId }, data: { heroGearAt: at, ...gov } });
    return true;
  }));
}

/** Équipement du gouverneur, pièce par pièce (emplacement = clé). */
async function upsertGovGear(tx: Prisma.TransactionClient, playerId: string, gear: GearObservation[]) {
  for (const g of gear) {
    await tx.playerGear.upsert({
      where: { playerId_slot: { playerId, slot: g.slot } },
      create: { playerId, ...g, name: g.name ?? null, iconUrl: g.iconUrl ?? null, power: g.power ?? null },
      update: {
        name: g.name ?? null, iconUrl: g.iconUrl ?? null, tier: g.tier, level: g.level, stars: g.stars, power: g.power ?? null,
        ...(g.charms ? { charms: g.charms } : {}),
      },
    });
  }
}

/** Champs détaillés d'un héros, seulement ceux fournis par la source. */
function heroDetail(h: HeroObservation) {
  return {
    ...(h.position !== undefined ? { position: h.position } : {}),
    ...(h.skillLevels ? { skillLevels: h.skillLevels } : {}),
    ...(h.exclusive !== undefined
      ? {
          // Nom inconnu de la source : on garde celui déjà relevé.
          ...(h.exclusive?.name || h.exclusive === null ? { exclusiveName: h.exclusive?.name ?? null } : {}),
          exclusiveLevel: h.exclusive?.level ?? null,
        }
      : {}),
    ...(h.gear ? { gear: h.gear } : {}),
  };
}

type Db = Pick<Prisma.TransactionClient, "$executeRaw">;

/**
 * Enregistre des positions de classement en une requête. Seuls les joueurs
 * déjà connus sont gardés ; une position plus ancienne n'écrase pas une récente.
 */
export async function recordRanks(
  rows: (RankObservation & { playerId: string; kingdomId: number })[],
  capturedAt: Date,
  db: Db = prisma,
): Promise<number> {
  if (rows.length === 0) return 0;
  return db.$executeRaw`
    INSERT INTO "PlayerRank" ("playerId", "board", "kingdomId", "rank", "score", "scoreLabel", "heroName", "capturedAt")
    SELECT r.pid, r.board, r.kid, r.rank, r.score::bigint, r.label, r.hero, ${capturedAt}
    FROM unnest(
      ${rows.map((r) => r.playerId)}::text[],
      ${rows.map((r) => r.board)}::text[],
      ${rows.map((r) => r.kingdomId)}::int[],
      ${rows.map((r) => r.rank)}::int[],
      ${rows.map((r) => (r.score == null ? null : r.score.toString()))}::text[],
      ${rows.map((r) => r.scoreLabel ?? null)}::text[],
      ${rows.map((r) => r.heroName ?? null)}::text[]
    ) AS r(pid, board, kid, rank, score, label, hero)
    JOIN "Player" p ON p.id = r.pid
    ON CONFLICT ("playerId", "board") DO UPDATE SET
      "kingdomId" = EXCLUDED."kingdomId", "rank" = EXCLUDED."rank", "score" = EXCLUDED."score",
      "scoreLabel" = EXCLUDED."scoreLabel", "heroName" = EXCLUDED."heroName", "capturedAt" = EXCLUDED."capturedAt"
    WHERE "PlayerRank"."capturedAt" <= EXCLUDED."capturedAt"`;
}

const SNAPSHOT_GAP_MS = 20 * 3600_000;

type SnapKey = { capturedAt: Date; source: DataSource; kingdomId: number; nickname: string; power: bigint | null; kills: bigint | null; allianceId: string | null };

/** Vrai si le nouveau relevé n'apporte rien par rapport au précédent (même source, mêmes valeurs, moins de 20 h). */
export function isSnapshotDuplicate(
  last: SnapKey | null,
  next: { capturedAt: Date; source: DataSource; kingdomId: number; nickname: string; power?: number | bigint | null; kills?: number | bigint | null; allianceId: string | null },
): boolean {
  if (!last || last.source !== next.source) return false;
  const gap = next.capturedAt.getTime() - last.capturedAt.getTime();
  if (gap < 0 || gap >= SNAPSHOT_GAP_MS) return false;
  const norm = (v: number | bigint) => (typeof v === "bigint" ? v.toString() : String(Math.round(v)));
  const same = (a: bigint | null, b: number | bigint | null | undefined) => b == null || (a != null && a.toString() === norm(b));
  return last.kingdomId === next.kingdomId && last.nickname === next.nickname && last.allianceId === next.allianceId && same(last.power, next.power) && same(last.kills, next.kills);
}
