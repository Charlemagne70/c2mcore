-- Île des joueurs : likes, prospérité et bonus.
ALTER TABLE "Player" ADD COLUMN "islandAt" TIMESTAMP(3);

CREATE TABLE "PlayerIsland" (
    "playerId" TEXT NOT NULL,
    "likes" INTEGER NOT NULL,
    "prosperity" INTEGER NOT NULL,
    "bonuses" JSONB NOT NULL DEFAULT '[]',
    "placedObjects" INTEGER,
    "imageHash" TEXT,
    "renderedAt" TIMESTAMP(3),
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlayerIsland_pkey" PRIMARY KEY ("playerId")
);

CREATE INDEX "PlayerIsland_prosperity_idx" ON "PlayerIsland"("prosperity" DESC);
CREATE INDEX "PlayerIsland_likes_idx" ON "PlayerIsland"("likes" DESC);

ALTER TABLE "PlayerIsland" ADD CONSTRAINT "PlayerIsland_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
