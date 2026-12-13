-- Date de la dernière relecture des héros équipés (rotation de l'équipement).
ALTER TABLE "Player" ADD COLUMN "heroGearAt" TIMESTAMP(3);
