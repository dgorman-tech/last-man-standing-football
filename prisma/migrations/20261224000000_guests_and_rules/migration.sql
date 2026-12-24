-- Guests: a User with no email. Signed-in users must still have one.
ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;
ALTER TABLE "User" ADD CONSTRAINT "User_clerk_needs_email" CHECK ("clerkId" IS NULL OR "email" IS NOT NULL);

ALTER TABLE "Entrant" ADD COLUMN "guestNameKey" TEXT,
  ADD COLUMN "addedByOrganizer" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "Entrant_competitionId_guestNameKey_key" ON "Entrant"("competitionId", "guestNameKey");
CREATE INDEX "Entrant_userId_idx" ON "Entrant"("userId");

CREATE TABLE "GuestCredential" (
    "entrantId" TEXT NOT NULL,
    "pinHash" TEXT NOT NULL,
    "pinSetAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resetAt" TIMESTAMP(3),
    CONSTRAINT "GuestCredential_pkey" PRIMARY KEY ("entrantId")
);
ALTER TABLE "GuestCredential" ADD CONSTRAINT "GuestCredential_entrantId_fkey"
  FOREIGN KEY ("entrantId") REFERENCES "Entrant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "GuestSession" (
    "id" TEXT NOT NULL,
    "entrantId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GuestSession_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "GuestSession_tokenHash_key" ON "GuestSession"("tokenHash");
CREATE INDEX "GuestSession_entrantId_idx" ON "GuestSession"("entrantId");
ALTER TABLE "GuestSession" ADD CONSTRAINT "GuestSession_entrantId_fkey"
  FOREIGN KEY ("entrantId") REFERENCES "Entrant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "GuestReturnLink" (
    "id" TEXT NOT NULL,
    "entrantId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GuestReturnLink_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "GuestReturnLink_tokenHash_key" ON "GuestReturnLink"("tokenHash");
CREATE INDEX "GuestReturnLink_entrantId_idx" ON "GuestReturnLink"("entrantId");
ALTER TABLE "GuestReturnLink" ADD CONSTRAINT "GuestReturnLink_entrantId_fkey"
  FOREIGN KEY ("entrantId") REFERENCES "Entrant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AuthThrottle" (
    "key" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "blockedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuthThrottle_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "AuthThrottle_updatedAt_idx" ON "AuthThrottle"("updatedAt");

-- One phone can be in two leagues as two guests, so an endpoint is unique per
-- user rather than globally.
DROP INDEX "PushSubscription_endpoint_key";
CREATE UNIQUE INDEX "PushSubscription_endpoint_userId_key" ON "PushSubscription"("endpoint", "userId");

-- League rules.
CREATE TYPE "Occasion" AS ENUM ('PUB', 'OFFICE', 'FRIENDS', 'GOOD_CAUSE');
ALTER TABLE "Competition" ADD COLUMN "allowTeamReuse" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "occasion" "Occasion",
  ADD COLUMN "cause" TEXT,
  ADD COLUMN "rulesChangedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "Competition_id_allowTeamReuse_key" ON "Competition"("id", "allowTeamReuse");

-- Pick carries the league's reuse setting, kept in step by the foreign key, so
-- the database itself still refuses a repeated team where reuse is off.
ALTER TABLE "Pick" ADD COLUMN "allowTeamReuse" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "teamCycle" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Pick" DROP CONSTRAINT "Pick_competitionId_fkey";
ALTER TABLE "Pick" ADD CONSTRAINT "Pick_competitionId_allowTeamReuse_fkey"
  FOREIGN KEY ("competitionId", "allowTeamReuse") REFERENCES "Competition"("id", "allowTeamReuse")
  ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "Pick_entrantId_teamId_active_key";
CREATE UNIQUE INDEX "Pick_entrantId_teamId_active_key" ON "Pick"("entrantId", "teamCycle", "teamId")
  WHERE "result" <> 'VOID' AND "isWildcard" = false AND "allowTeamReuse" = false;
