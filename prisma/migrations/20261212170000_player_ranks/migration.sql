-- AlterTable
ALTER TABLE "Player" ADD COLUMN     "allianceRank" INTEGER,
ADD COLUMN     "lastActiveAt" TIMESTAMP(3),
ADD COLUMN     "vip" INTEGER;

-- CreateTable
CREATE TABLE "PlayerRank" (
    "playerId" TEXT NOT NULL,
    "board" TEXT NOT NULL,
    "kingdomId" INTEGER NOT NULL,
    "rank" INTEGER,
    "score" BIGINT,
    "scoreLabel" TEXT,
    "heroName" TEXT,
    "capturedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlayerRank_pkey" PRIMARY KEY ("playerId","board")
);

-- CreateIndex
CREATE INDEX "PlayerRank_board_kingdomId_idx" ON "PlayerRank"("board", "kingdomId");

-- AddForeignKey
ALTER TABLE "PlayerRank" ADD CONSTRAINT "PlayerRank_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
