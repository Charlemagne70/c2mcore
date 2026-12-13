import { z } from "zod";

/** Nombre ou chaîne numérique (les exports tableur mettent souvent des strings). */
const bigNum = z
  .union([z.number(), z.string().regex(/^\d+$/), z.bigint()])
  .transform((v) => BigInt(v));

const optBig = bigNum.optional().nullable();

export const heroObservation = z.object({
  heroId: z.string().min(1),
  name: z.string().optional(),
  rarity: z.string().optional(),
  iconUrl: z.string().url().optional().nullable(),
  level: z.number().int().min(1),
  stars: z.number().int().min(0),
  power: optBig,
  position: z.number().int().min(0).optional().nullable(),
  skillLevels: z.array(z.number().int().min(0)).optional(),
  exclusive: z.object({ name: z.string().nullable(), level: z.number().int().min(0) }).optional().nullable(),
  gear: z
    .array(z.object({
      slot: z.string(),
      name: z.string().nullable(),
      level: z.number().int().min(0),
      refine: z.number().int().min(0),
      quality: z.string().nullable(),
      iconUrl: z.string().url().nullable().optional(),
    }))
    .optional(),
});
export type HeroObservation = z.infer<typeof heroObservation>;
export type GearObservation = z.infer<typeof gearObservation>;
export type HeroGearPiece = NonNullable<HeroObservation["gear"]>[number];

export const gearObservation = z.object({
  slot: z.string().min(1),
  name: z.string().optional().nullable(),
  iconUrl: z.string().url().optional().nullable(),
  tier: z.string().min(1),
  level: z.number().int().min(0),
  stars: z.number().int().min(0).default(0),
  power: optBig,
  charms: z.array(z.number().int().min(0)).optional(),
});

export const rankObservation = z.object({
  board: z.string().min(1),
  rank: z.number().int().min(1).nullable(),
  score: optBig,
  scoreLabel: z.string().nullable().optional(),
  heroName: z.string().nullable().optional(),
});
export type RankObservation = z.infer<typeof rankObservation>;

/**
 * Une observation de joueur, quelle que soit sa source. Seuls l'ID, le pseudo
 * et le royaume sont obligatoires ; tout le reste enrichit le profil s'il est là.
 */
export const playerObservation = z.object({
  playerId: z.string().regex(/^\d+$/, "Governor ID numérique attendu"),
  nickname: z.string().min(1),
  kingdomId: z.number().int().positive(),
  capturedAt: z.coerce.date().optional(),
  avatarUrl: z.string().url().optional().nullable(),
  alliance: z
    .object({ tag: z.string().min(1).max(8), name: z.string().min(1), flagUrl: z.string().url().optional().nullable() })
    .optional()
    .nullable(),
  castleLevel: z.number().int().min(1).optional().nullable(),
  power: optBig,
  kills: optBig,
  deaths: optBig,
  troopPower: optBig,
  heroPower: optBig,
  buildingPower: optBig,
  researchPower: optBig,
  gearPower: optBig,
  charmPower: optBig,
  petPower: optBig,
  heroes: z.array(heroObservation).optional(),
  gear: z.array(gearObservation).optional(),
  /** Équipement du gouverneur masqué par le joueur (undefined = la source ne dit rien). */
  govGearHidden: z.boolean().optional(),
  vip: z.number().int().min(0).optional().nullable(),
  allianceRank: z.number().int().min(1).max(5).optional().nullable(),
  lastActiveAt: z.coerce.date().optional().nullable(),
  x: z.number().int().min(0).optional().nullable(),
  y: z.number().int().min(0).optional().nullable(),
  /** undefined = inconnu ; null = pas de bouclier / pas en feu. */
  shieldEndsAt: z.coerce.date().optional().nullable(),
  burnEndsAt: z.coerce.date().optional().nullable(),
  ranks: z.array(rankObservation).optional(),
});

export type PlayerObservation = z.infer<typeof playerObservation>;
export type PlayerObservationInput = z.input<typeof playerObservation>;

export const ingestBatch = z.object({
  source: z.enum(["GIFTCODE_API", "COMMUNITY", "IMPORT", "MANUAL", "MIGHTPULSE", "JEABSLIST"]),
  players: z.array(playerObservation).min(1).max(5000),
});
