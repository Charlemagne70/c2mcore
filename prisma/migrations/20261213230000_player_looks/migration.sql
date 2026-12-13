-- Niveaux des troupes et apparences équipées des joueurs.
ALTER TABLE "Player" ADD COLUMN "troops" JSONB;
ALTER TABLE "Player" ADD COLUMN "skins" JSONB;
ALTER TABLE "Player" ADD COLUMN "looksAt" TIMESTAMP(3);
