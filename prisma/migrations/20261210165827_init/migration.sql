-- CreateEnum
CREATE TYPE "DataSource" AS ENUM ('GIFTCODE_API', 'COMMUNITY', 'IMPORT', 'MANUAL', 'DEMO');

-- CreateEnum
CREATE TYPE "GearSlot" AS ENUM ('HELMET', 'ARMOR', 'GLOVES', 'BOOTS', 'RING', 'AMULET');

-- CreateEnum
CREATE TYPE "RedemptionStatus" AS ENUM ('PENDING', 'SUCCESS', 'ALREADY_REDEEMED', 'EXPIRED', 'INVALID', 'ERROR');

-- CreateTable
CREATE TABLE "Kingdom" (
    "id" INTEGER NOT NULL,
    "name" TEXT,
    "openedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Kingdom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KingdomSnapshot" (
    "id" TEXT NOT NULL,
    "kingdomId" INTEGER NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "totalPower" BIGINT NOT NULL,
    "activePower" BIGINT,
    "top100Power" BIGINT,
    "playerCount" INTEGER NOT NULL,
    "activePlayers" INTEGER,
    "totalKills" BIGINT,
    "source" "DataSource" NOT NULL,

    CONSTRAINT "KingdomSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alliance" (
    "id" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kingdomId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Alliance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AllianceSnapshot" (
    "id" TEXT NOT NULL,
    "allianceId" TEXT NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "power" BIGINT NOT NULL,
    "kills" BIGINT,
    "memberCount" INTEGER NOT NULL,
    "source" "DataSource" NOT NULL,

    CONSTRAINT "AllianceSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Player" (
    "id" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "kingdomId" INTEGER NOT NULL,
    "allianceId" TEXT,
    "castleLevel" INTEGER,
    "power" BIGINT,
    "kills" BIGINT,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayerNameChange" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "oldName" TEXT NOT NULL,
    "newName" TEXT NOT NULL,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlayerNameChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayerSnapshot" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nickname" TEXT NOT NULL,
    "kingdomId" INTEGER NOT NULL,
    "allianceId" TEXT,
    "castleLevel" INTEGER,
    "power" BIGINT,
    "kills" BIGINT,
    "deaths" BIGINT,
    "troopPower" BIGINT,
    "heroPower" BIGINT,
    "buildingPower" BIGINT,
    "researchPower" BIGINT,
    "gearPower" BIGINT,
    "charmPower" BIGINT,
    "petPower" BIGINT,
    "source" "DataSource" NOT NULL,

    CONSTRAINT "PlayerSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Hero" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rarity" TEXT NOT NULL,
    "generation" INTEGER NOT NULL DEFAULT 1,
    "troopType" TEXT,

    CONSTRAINT "Hero_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayerHero" (
    "playerId" TEXT NOT NULL,
    "heroId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "stars" INTEGER NOT NULL,
    "power" BIGINT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlayerHero_pkey" PRIMARY KEY ("playerId","heroId")
);

-- CreateTable
CREATE TABLE "PlayerGear" (
    "playerId" TEXT NOT NULL,
    "slot" "GearSlot" NOT NULL,
    "tier" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "stars" INTEGER NOT NULL DEFAULT 0,
    "power" BIGINT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlayerGear_pkey" PRIMARY KEY ("playerId","slot")
);

-- CreateTable
CREATE TABLE "Transfer" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "fromKingdomId" INTEGER NOT NULL,
    "toKingdomId" INTEGER NOT NULL,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "powerAtTransfer" BIGINT,

    CONSTRAINT "Transfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KvkSeason" (
    "id" SERIAL NOT NULL,
    "number" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),

    CONSTRAINT "KvkSeason_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KvkMatch" (
    "id" TEXT NOT NULL,
    "seasonId" INTEGER NOT NULL,
    "kingdomAId" INTEGER NOT NULL,
    "kingdomBId" INTEGER NOT NULL,
    "winnerKingdomId" INTEGER,
    "scoreA" BIGINT,
    "scoreB" BIGINT,
    "predictedProbA" DOUBLE PRECISION,
    "predictedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KvkMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GiftCode" (
    "code" TEXT NOT NULL,
    "rewards" TEXT,
    "expiresAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GiftCode_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "GiftRedemption" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" "RedemptionStatus" NOT NULL DEFAULT 'PENDING',
    "message" TEXT,
    "redeemedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GiftRedemption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KingdomSnapshot_kingdomId_capturedAt_idx" ON "KingdomSnapshot"("kingdomId", "capturedAt");

-- CreateIndex
CREATE INDEX "Alliance_name_idx" ON "Alliance"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Alliance_kingdomId_tag_key" ON "Alliance"("kingdomId", "tag");

-- CreateIndex
CREATE INDEX "AllianceSnapshot_allianceId_capturedAt_idx" ON "AllianceSnapshot"("allianceId", "capturedAt");

-- CreateIndex
CREATE INDEX "Player_kingdomId_power_idx" ON "Player"("kingdomId", "power" DESC);

-- CreateIndex
CREATE INDEX "Player_allianceId_idx" ON "Player"("allianceId");

-- CreateIndex
CREATE INDEX "Player_nickname_idx" ON "Player"("nickname");

-- CreateIndex
CREATE INDEX "PlayerNameChange_playerId_detectedAt_idx" ON "PlayerNameChange"("playerId", "detectedAt");

-- CreateIndex
CREATE INDEX "PlayerSnapshot_playerId_capturedAt_idx" ON "PlayerSnapshot"("playerId", "capturedAt");

-- CreateIndex
CREATE INDEX "PlayerSnapshot_capturedAt_idx" ON "PlayerSnapshot"("capturedAt");

-- CreateIndex
CREATE INDEX "Transfer_detectedAt_idx" ON "Transfer"("detectedAt");

-- CreateIndex
CREATE INDEX "Transfer_fromKingdomId_detectedAt_idx" ON "Transfer"("fromKingdomId", "detectedAt");

-- CreateIndex
CREATE INDEX "Transfer_toKingdomId_detectedAt_idx" ON "Transfer"("toKingdomId", "detectedAt");

-- CreateIndex
CREATE UNIQUE INDEX "KvkSeason_number_key" ON "KvkSeason"("number");

-- CreateIndex
CREATE UNIQUE INDEX "KvkMatch_seasonId_kingdomAId_kingdomBId_key" ON "KvkMatch"("seasonId", "kingdomAId", "kingdomBId");

-- CreateIndex
CREATE UNIQUE INDEX "GiftRedemption_playerId_code_key" ON "GiftRedemption"("playerId", "code");

-- AddForeignKey
ALTER TABLE "KingdomSnapshot" ADD CONSTRAINT "KingdomSnapshot_kingdomId_fkey" FOREIGN KEY ("kingdomId") REFERENCES "Kingdom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alliance" ADD CONSTRAINT "Alliance_kingdomId_fkey" FOREIGN KEY ("kingdomId") REFERENCES "Kingdom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AllianceSnapshot" ADD CONSTRAINT "AllianceSnapshot_allianceId_fkey" FOREIGN KEY ("allianceId") REFERENCES "Alliance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Player" ADD CONSTRAINT "Player_kingdomId_fkey" FOREIGN KEY ("kingdomId") REFERENCES "Kingdom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Player" ADD CONSTRAINT "Player_allianceId_fkey" FOREIGN KEY ("allianceId") REFERENCES "Alliance"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerNameChange" ADD CONSTRAINT "PlayerNameChange_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerSnapshot" ADD CONSTRAINT "PlayerSnapshot_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerHero" ADD CONSTRAINT "PlayerHero_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerHero" ADD CONSTRAINT "PlayerHero_heroId_fkey" FOREIGN KEY ("heroId") REFERENCES "Hero"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerGear" ADD CONSTRAINT "PlayerGear_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transfer" ADD CONSTRAINT "Transfer_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transfer" ADD CONSTRAINT "Transfer_fromKingdomId_fkey" FOREIGN KEY ("fromKingdomId") REFERENCES "Kingdom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transfer" ADD CONSTRAINT "Transfer_toKingdomId_fkey" FOREIGN KEY ("toKingdomId") REFERENCES "Kingdom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KvkMatch" ADD CONSTRAINT "KvkMatch_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "KvkSeason"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KvkMatch" ADD CONSTRAINT "KvkMatch_kingdomAId_fkey" FOREIGN KEY ("kingdomAId") REFERENCES "Kingdom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KvkMatch" ADD CONSTRAINT "KvkMatch_kingdomBId_fkey" FOREIGN KEY ("kingdomBId") REFERENCES "Kingdom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KvkMatch" ADD CONSTRAINT "KvkMatch_winnerKingdomId_fkey" FOREIGN KEY ("winnerKingdomId") REFERENCES "Kingdom"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GiftRedemption" ADD CONSTRAINT "GiftRedemption_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GiftRedemption" ADD CONSTRAINT "GiftRedemption_code_fkey" FOREIGN KEY ("code") REFERENCES "GiftCode"("code") ON DELETE CASCADE ON UPDATE CASCADE;
