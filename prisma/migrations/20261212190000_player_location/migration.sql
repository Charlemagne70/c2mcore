-- AlterTable
ALTER TABLE "Player" ADD COLUMN     "burnEndsAt" TIMESTAMP(3),
ADD COLUMN     "coordsAt" TIMESTAMP(3),
ADD COLUMN     "shieldEndsAt" TIMESTAMP(3),
ADD COLUMN     "x" INTEGER,
ADD COLUMN     "y" INTEGER;
