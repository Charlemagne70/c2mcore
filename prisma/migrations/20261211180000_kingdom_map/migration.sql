-- CreateTable
CREATE TABLE "KingdomMap" (
    "kingdomId" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "observedAt" TIMESTAMP(3),
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KingdomMap_pkey" PRIMARY KEY ("kingdomId")
);
