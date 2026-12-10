-- AlterTable
ALTER TABLE "Kingdom" ADD COLUMN     "eventsSyncedAt" TIMESTAMP(3),
ADD COLUMN     "warRecordSyncedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "KvkMatch" ADD COLUMN     "battleAt" TIMESTAMP(3),
ADD COLUMN     "outcome" TEXT,
ADD COLUMN     "prepWinnerId" INTEGER;

-- AlterTable
ALTER TABLE "KvkSeason" ADD COLUMN     "battleAt" TIMESTAMP(3),
ADD COLUMN     "drawAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "TransferEvent" (
    "number" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "announced" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "windowTo" TIMESTAMP(3),
    "totalGroups" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransferEvent_pkey" PRIMARY KEY ("number")
);

-- CreateTable
CREATE TABLE "KingdomEvent" (
    "id" TEXT NOT NULL,
    "kingdomId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "beginAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "source" "DataSource" NOT NULL,

    CONSTRAINT "KingdomEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KingdomEvent_kingdomId_endAt_idx" ON "KingdomEvent"("kingdomId", "endAt");

-- CreateIndex
CREATE UNIQUE INDEX "KingdomEvent_kingdomId_name_beginAt_key" ON "KingdomEvent"("kingdomId", "name", "beginAt");

