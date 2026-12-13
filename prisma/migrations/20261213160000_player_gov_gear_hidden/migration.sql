-- Équipement du gouverneur masqué par le joueur (null = inconnu) et date du relevé.
ALTER TABLE "Player" ADD COLUMN "govGearHidden" BOOLEAN;
ALTER TABLE "Player" ADD COLUMN "govGearAt" TIMESTAMP(3);
