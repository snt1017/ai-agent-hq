ALTER TABLE "IntegrationGrant" ADD COLUMN "directorLibraries" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "PythonLibraryReview" (
  "executionId" TEXT PRIMARY KEY REFERENCES "PythonExecution"("id") ON DELETE CASCADE,
  "grantId" TEXT NOT NULL,
  "packages" JSONB NOT NULL,
  "state" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "decidedAt" TIMESTAMP(3)
);
