-- AlterEnum
ALTER TYPE "CardType" ADD VALUE 'PEEK';

-- AlterTable
ALTER TABLE "Competition" ADD COLUMN     "cardsDisabledBelowEntrants" INTEGER;
