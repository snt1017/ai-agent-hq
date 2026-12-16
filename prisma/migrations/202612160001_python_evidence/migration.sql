-- CreateTable
CREATE TABLE "PythonExecution" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "agentName" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "stdout" TEXT NOT NULL DEFAULT '',
    "stderr" TEXT NOT NULL DEFAULT '',
    "exitCode" INTEGER,
    "error" TEXT,

    CONSTRAINT "PythonExecution_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PythonExecution_taskId_agentId_key" ON "PythonExecution"("taskId", "agentId");

-- AddForeignKey
ALTER TABLE "PythonExecution" ADD CONSTRAINT "PythonExecution_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

