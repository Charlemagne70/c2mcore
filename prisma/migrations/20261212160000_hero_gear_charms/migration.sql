-- AlterTable
ALTER TABLE "PlayerGear" ADD COLUMN     "charms" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- AlterTable
ALTER TABLE "PlayerHero" ADD COLUMN     "exclusiveLevel" INTEGER,
ADD COLUMN     "exclusiveName" TEXT,
ADD COLUMN     "gear" JSONB,
ADD COLUMN     "position" INTEGER,
ADD COLUMN     "skillLevels" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
