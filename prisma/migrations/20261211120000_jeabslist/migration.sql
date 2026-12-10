-- AlterEnum
ALTER TYPE "DataSource" ADD VALUE 'JEABSLIST';

-- CreateTable
CREATE TABLE "ApiUsage" (
    "source" "DataSource" NOT NULL,
    "day" TEXT NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ApiUsage_pkey" PRIMARY KEY ("source","day")
);

-- CreateTable
CREATE TABLE "PlayerLead" (
    "id" TEXT NOT NULL,
    "kingdomId" INTEGER NOT NULL,
    "allianceTag" TEXT,
    "source" "DataSource" NOT NULL,
    "discoveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlayerLead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlayerLead_discoveredAt_idx" ON "PlayerLead"("discoveredAt");

-- AlterTable
ALTER TABLE "Kingdom" ADD COLUMN     "jeabslistSyncedAt" TIMESTAMP(3);
