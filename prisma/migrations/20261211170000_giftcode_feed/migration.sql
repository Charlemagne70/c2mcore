-- AlterTable
ALTER TABLE "GiftCode" ADD COLUMN     "seenAt" TIMESTAMP(3),
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'manual';
