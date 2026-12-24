-- CreateEnum
CREATE TYPE "CardType" AS ENUM ('DOUBLE_CHANCE', 'ABSTAIN', 'WILDCARD');

-- AlterTable
ALTER TABLE "Pick" ADD COLUMN "isWildcard" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "CompetitionCard" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "cardType" "CardType" NOT NULL,
    "walletCount" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "CompetitionCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CardPlay" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "entrantId" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "cardType" "CardType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CardPlay_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CompetitionCard_competitionId_cardType_key" ON "CompetitionCard"("competitionId", "cardType");

-- CreateIndex
CREATE INDEX "CardPlay_competitionId_idx" ON "CardPlay"("competitionId");

-- CreateIndex
CREATE INDEX "CardPlay_roundId_idx" ON "CardPlay"("roundId");

-- CreateIndex
CREATE UNIQUE INDEX "CardPlay_entrantId_roundId_key" ON "CardPlay"("entrantId", "roundId");

-- Relax Pick round-uniqueness to allow Double Chance's two legs.
DROP INDEX "Pick_entrantId_roundId_key";
CREATE UNIQUE INDEX "Pick_entrantId_roundId_teamId_key" ON "Pick"("entrantId", "roundId", "teamId");

-- Team-usage partial index now also excludes wildcard legs (reuse is one-shot,
-- so a wildcard leg must not consume the team or block the original use).
DROP INDEX "Pick_entrantId_teamId_active_key";
CREATE UNIQUE INDEX "Pick_entrantId_teamId_active_key"
  ON "Pick"("entrantId", "teamId")
  WHERE "result" <> 'VOID' AND "isWildcard" = false;

-- AddForeignKey
ALTER TABLE "CompetitionCard" ADD CONSTRAINT "CompetitionCard_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardPlay" ADD CONSTRAINT "CardPlay_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardPlay" ADD CONSTRAINT "CardPlay_entrantId_fkey" FOREIGN KEY ("entrantId") REFERENCES "Entrant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardPlay" ADD CONSTRAINT "CardPlay_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "Round"("id") ON DELETE CASCADE ON UPDATE CASCADE;
