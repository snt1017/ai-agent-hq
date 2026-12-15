CREATE TABLE "AgentPreference" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "agentId" TEXT NOT NULL REFERENCES "Agent"("id") ON DELETE CASCADE,
    "connectionId" TEXT NOT NULL REFERENCES "Connection"("id") ON DELETE CASCADE,
    "text" VARCHAR(500) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "AgentPreference_agentId_connectionId_text_key"
    ON "AgentPreference"("agentId", "connectionId", "text");
