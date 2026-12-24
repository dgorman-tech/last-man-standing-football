-- AlterTable
ALTER TABLE "Competition" ADD COLUMN     "settlementNote" TEXT;

-- AlterTable
ALTER TABLE "Entrant" ADD COLUMN     "hasPaid" BOOLEAN NOT NULL DEFAULT false;
