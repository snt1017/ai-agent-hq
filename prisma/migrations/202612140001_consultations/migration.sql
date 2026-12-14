CREATE TABLE "Consultation" (
  "taskId" TEXT PRIMARY KEY REFERENCES "Task"("id") ON DELETE CASCADE,
  "peerId" TEXT NOT NULL REFERENCES "Agent"("id"),
  "connectionId" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "instructions" TEXT NOT NULL,
  "question" TEXT,
  "reply" TEXT,
  "startedAt" TIMESTAMP(3),
  "answeredAt" TIMESTAMP(3),
  "inputTokens" INTEGER,
  "outputTokens" INTEGER
);
CREATE INDEX "Consultation_peerId_idx" ON "Consultation"("peerId");
