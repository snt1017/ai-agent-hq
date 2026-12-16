-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "usedIntegration" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Integration" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "encrypted" TEXT NOT NULL,

    CONSTRAINT "Integration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationGrant" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "intervalMinutes" INTEGER NOT NULL,
    "nextAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publicReply" BOOLEAN NOT NULL DEFAULT false,
    "slackGrantId" TEXT,
    "offset" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "IntegrationGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TriageReceipt" (
    "grantId" TEXT NOT NULL,
    "issueId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TriageReceipt_pkey" PRIMARY KEY ("grantId","issueId")
);

-- CreateIndex
CREATE INDEX "IntegrationGrant_nextAt_idx" ON "IntegrationGrant"("nextAt");

-- CreateIndex
CREATE UNIQUE INDEX "IntegrationGrant_agentId_integrationId_key" ON "IntegrationGrant"("agentId", "integrationId");

-- AddForeignKey
ALTER TABLE "IntegrationGrant" ADD CONSTRAINT "IntegrationGrant_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationGrant" ADD CONSTRAINT "IntegrationGrant_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "Integration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationGrant" ADD CONSTRAINT "IntegrationGrant_slackGrantId_fkey" FOREIGN KEY ("slackGrantId") REFERENCES "IntegrationGrant"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "TriageReceipt" ADD CONSTRAINT "TriageReceipt_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "IntegrationGrant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

