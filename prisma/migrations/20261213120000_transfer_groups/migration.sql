-- Groupes de transfert et Transfer Score des royaumes
CREATE TABLE "TransferGroup" (
    "event" INTEGER NOT NULL,
    "group" INTEGER NOT NULL,
    "minKingdom" INTEGER NOT NULL,
    "maxKingdom" INTEGER NOT NULL,
    "kingdoms" INTEGER NOT NULL,
    "transfers" INTEGER,
    "capOrdinary" BIGINT,
    "capLeading" BIGINT,
    "tier" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TransferGroup_pkey" PRIMARY KEY ("event","group")
);

CREATE TABLE "KingdomTransferScore" (
    "event" INTEGER NOT NULL,
    "kingdomId" INTEGER NOT NULL,
    "group" INTEGER NOT NULL,
    "top100" BIGINT,
    "rankGlobal" INTEGER,
    "rankGroup" INTEGER,
    "leading" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "KingdomTransferScore_pkey" PRIMARY KEY ("event","kingdomId")
);

CREATE INDEX "KingdomTransferScore_event_group_idx" ON "KingdomTransferScore"("event", "group");
