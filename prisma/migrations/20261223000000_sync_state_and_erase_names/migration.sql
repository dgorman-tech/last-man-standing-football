-- When a feed sync last started (one row, id = 'feed').
CREATE TABLE "SyncState" (
    "id" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SyncState_pkey" PRIMARY KEY ("id")
);
INSERT INTO "SyncState" ("id", "startedAt") VALUES ('feed', '1970-01-01T00:00:00Z');

-- Account deletion used to leave per-competition names behind. Clear them for
-- accounts that are already deleted.
UPDATE "Entrant" SET "displayName" = NULL
WHERE "userId" IN (SELECT "id" FROM "User" WHERE "deletedAt" IS NOT NULL);
