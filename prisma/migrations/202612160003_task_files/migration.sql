CREATE TABLE "TaskFile" (
  "id" TEXT PRIMARY KEY,
  "taskId" TEXT NOT NULL REFERENCES "Task"("id") ON DELETE CASCADE,
  "executionId" TEXT REFERENCES "PythonExecution"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "digest" TEXT NOT NULL,
  "bytes" BYTEA NOT NULL
);
CREATE INDEX "TaskFile_taskId_idx" ON "TaskFile"("taskId");
