-- Rangs mondiaux des joueurs sur chaque classement.
ALTER TABLE "PlayerRank" ADD COLUMN "globalRank" INTEGER;
ALTER TABLE "PlayerRank" ADD COLUMN "globalTotal" INTEGER;
ALTER TABLE "Player" ADD COLUMN "standingsAt" TIMESTAMP(3);
