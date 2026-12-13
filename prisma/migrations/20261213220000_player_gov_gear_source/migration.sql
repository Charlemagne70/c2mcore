-- Origine de l'équipement du gouverneur (profil ou rapport de combat partagé).
ALTER TABLE "Player" ADD COLUMN "govGearSource" TEXT;
ALTER TABLE "Player" ADD COLUMN "govGearReportAt" TIMESTAMP(3);
