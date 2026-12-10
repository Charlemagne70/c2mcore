/**
 * Données de DÉMONSTRATION, entièrement fictives (source = DEMO), pour
 * développer sans clé API. Ne jamais lancer en production :
 *   npm run db:seed        (refuse de tourner si NODE_ENV=production)
 *   npm run db:seed:clear  (supprime uniquement les données DEMO)
 */
import "dotenv/config";
import { prisma } from "../src/lib/db";
import { ingestPlayer } from "../src/lib/ingest/ingest";
import { playerObservation } from "../src/lib/ingest/schema";

const DAY = 86_400_000;
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];

const KINGDOMS = [101, 102, 103, 104, 105, 106];
const HEROES = [
  ["demo-aurel", "Aurel (démo)", "mythic"],
  ["demo-brisa", "Brisa (démo)", "mythic"],
  ["demo-corvin", "Corvin (démo)", "epic"],
  ["demo-dalia", "Dalia (démo)", "epic"],
  ["demo-eskil", "Eskil (démo)", "rare"],
] as const;
const SLOTS = ["HELMET", "ARMOR", "GLOVES", "BOOTS", "RING", "AMULET"];
const TIERS = ["rare", "epic", "legendary", "mythic"];
const SYL = ["ka", "ri", "mo", "zen", "tor", "vel", "lu", "dra", "nox", "fe", "bel", "sa"];
const name = () => pick(SYL) + pick(SYL) + (rand() < 0.3 ? pick(SYL) : "") + (rand() < 0.2 ? Math.floor(rand() * 99) : "");

async function clear() {
  const demoPlayers = await prisma.playerSnapshot.findMany({ where: { source: "DEMO" }, select: { playerId: true }, distinct: ["playerId"] });
  await prisma.player.deleteMany({ where: { id: { in: demoPlayers.map((p) => p.playerId) } } });
  await prisma.kingdomSnapshot.deleteMany({ where: { source: "DEMO" } });
  await prisma.allianceSnapshot.deleteMany({ where: { source: "DEMO" } });
  await prisma.kvkSeason.deleteMany({ where: { number: { gte: 9000 } } });
  await prisma.alliance.deleteMany({ where: { kingdomId: { in: KINGDOMS } } });
  await prisma.kingdom.deleteMany({ where: { id: { in: KINGDOMS } } });
  await prisma.hero.deleteMany({ where: { id: { startsWith: "demo-" } } });
}

async function main() {
  if (process.argv.includes("--clear")) {
    await clear();
    console.log("Données de démo supprimées.");
    return;
  }
  if (process.env.NODE_ENV === "production") throw new Error("Seed de démo interdit en production.");
  await clear();

  for (const [id, n, rarity] of HEROES) await prisma.hero.create({ data: { id, name: n, rarity, troopType: pick(["infantry", "cavalry", "archer"]) } });

  const now = Date.now();
  const days = [28, 21, 14, 7, 0];
  let gid = 900000001;
  const players: { id: string; kingdom: number; tag: string; base: number; growth: number; nick: string }[] = [];
  for (const k of KINGDOMS) {
    const strength = 0.6 + rand() * 0.8;
    const tags = Array.from({ length: 4 }, () => name().slice(0, 3).toUpperCase());
    for (let i = 0; i < 40; i++) {
      players.push({ id: String(gid++), kingdom: k, tag: pick(tags), base: strength * (20e6 + rand() ** 3 * 400e6), growth: 0.005 + rand() * 0.03, nick: name() });
    }
  }
  // Quelques migrants pour la démo des transferts.
  const movers = new Set(players.filter(() => rand() < 0.05).map((p) => p.id));

  for (const d of days) {
    const at = new Date(now - d * DAY);
    for (const p of players) {
      const weeks = (28 - d) / 7;
      const power = Math.round(p.base * (1 + p.growth) ** weeks);
      const moved = movers.has(p.id) && d <= 7;
      const kingdom = moved ? KINGDOMS[(KINGDOMS.indexOf(p.kingdom) + 1) % KINGDOMS.length] : p.kingdom;
      const detailed = d === 0;
      const obs = playerObservation.parse({
        playerId: p.id,
        nickname: p.nick,
        kingdomId: kingdom,
        capturedAt: at,
        alliance: moved ? null : { tag: p.tag, name: `${p.tag} Légion (démo)` },
        castleLevel: Math.min(30, 15 + Math.floor(power / 2e7)),
        power,
        kills: Math.round(power * (0.5 + rand())),
        ...(detailed && {
          deaths: Math.round(power * rand() * 0.1),
          troopPower: Math.round(power * 0.38),
          heroPower: Math.round(power * 0.2),
          buildingPower: Math.round(power * 0.17),
          researchPower: Math.round(power * 0.15),
          gearPower: Math.round(power * 0.06),
          charmPower: Math.round(power * 0.03),
          petPower: Math.round(power * 0.01),
          heroes: HEROES.filter(() => rand() < 0.8).map(([heroId]) => ({ heroId, level: 30 + Math.floor(rand() * 50), stars: 1 + Math.floor(rand() * 5), power: Math.round(power * 0.02 * (0.5 + rand())) })),
          gear: SLOTS.map((slot) => ({ slot, tier: pick(TIERS), level: Math.floor(rand() * 60), stars: Math.floor(rand() * 4) })),
        }),
      });
      await ingestPlayer(obs, "DEMO");
    }
    // Snapshots royaume / alliance à cette date
    for (const k of KINGDOMS) {
      const rows = await prisma.player.findMany({ where: { kingdomId: k }, select: { power: true }, orderBy: { power: "desc" } });
      const powers = rows.map((r) => Number(r.power ?? 0));
      const total = powers.reduce((a, b) => a + b, 0);
      await prisma.kingdomSnapshot.create({
        data: {
          kingdomId: k,
          capturedAt: at,
          totalPower: BigInt(total),
          top100Power: BigInt(powers.slice(0, 100).reduce((a, b) => a + b, 0)),
          activePower: BigInt(Math.round(total * 0.8)),
          playerCount: rows.length,
          activePlayers: Math.round(rows.length * 0.75),
          source: "DEMO",
        },
      });
    }
    const alliances = await prisma.alliance.findMany({ where: { kingdomId: { in: KINGDOMS } }, include: { members: true } });
    for (const a of alliances) {
      await prisma.allianceSnapshot.create({
        data: { allianceId: a.id, capturedAt: at, power: a.members.reduce((s, m) => s + (m.power ?? 0n), 0n), memberCount: a.members.length, source: "DEMO" },
      });
    }
  }

  // KvK : deux saisons passées + une en cours (numéros ≥ 9000 = démo)
  for (const [num, offset] of [[9001, 60], [9002, 30], [9003, -3]] as const) {
    const season = await prisma.kvkSeason.create({ data: { number: num, startsAt: new Date(now - offset * DAY) } });
    const order = [...KINGDOMS].sort(() => rand() - 0.5);
    for (let i = 0; i < order.length; i += 2) {
      const [a, b] = [order[i], order[i + 1]];
      const done = offset > 0;
      await prisma.kvkMatch.create({
        data: {
          seasonId: season.id,
          kingdomAId: a,
          kingdomBId: b,
          predictedProbA: done ? 0.3 + rand() * 0.4 : null,
          winnerKingdomId: done ? (rand() < 0.5 ? a : b) : null,
        },
      });
    }
  }
  await prisma.giftCode.upsert({ where: { code: "DEMO2026" }, create: { code: "DEMO2026", rewards: "Code fictif de démonstration" }, update: {} });
  console.log(`Démo : ${players.length} joueurs fictifs, ${KINGDOMS.length} royaumes, 3 saisons KvK.`);
}

main().finally(() => prisma.$disconnect());
