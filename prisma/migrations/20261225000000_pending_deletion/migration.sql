CREATE TABLE "PendingDeletion" (
  "clerkId" TEXT PRIMARY KEY,
  "retryAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PendingDeletion_retryAt_idx" ON "PendingDeletion"("retryAt");
