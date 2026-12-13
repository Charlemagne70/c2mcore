-- Note de préparation KvK, scores aux événements spéciaux et bilan des combats.
ALTER TABLE "Player" ADD COLUMN "prep" JSONB,
ADD COLUMN "prepAt" TIMESTAMP(3),
ADD COLUMN "eventScores" JSONB,
ADD COLUMN "eventsAt" TIMESTAMP(3),
ADD COLUMN "battleRecord" JSONB;
