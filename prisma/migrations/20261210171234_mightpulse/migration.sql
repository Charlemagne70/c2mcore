/*
  Warnings:

  - The primary key for the `PlayerGear` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - Changed the type of `slot` on the `PlayerGear` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- AlterEnum
ALTER TYPE "DataSource" ADD VALUE 'MIGHTPULSE';

-- AlterTable
ALTER TABLE "KingdomSnapshot" ADD COLUMN     "allianceCount" INTEGER,
ADD COLUMN     "powerGain7d" BIGINT;

-- AlterTable
ALTER TABLE "PlayerGear" DROP CONSTRAINT "PlayerGear_pkey",
ADD COLUMN     "name" TEXT,
DROP COLUMN "slot",
ADD COLUMN     "slot" TEXT NOT NULL,
ADD CONSTRAINT "PlayerGear_pkey" PRIMARY KEY ("playerId", "slot");

-- DropEnum
DROP TYPE "GearSlot";

-- CreateTable
CREATE TABLE "SyncRun" (
    "id" TEXT NOT NULL,
    "job" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "requests" INTEGER NOT NULL DEFAULT 0,
    "items" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'running',
    "message" TEXT,

    CONSTRAINT "SyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrackedTarget" (
    "id" TEXT NOT NULL,
    "kingdomId" INTEGER NOT NULL,
    "allianceTag" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrackedTarget_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SyncRun_job_startedAt_idx" ON "SyncRun"("job", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TrackedTarget_kingdomId_allianceTag_key" ON "TrackedTarget"("kingdomId", "allianceTag");
