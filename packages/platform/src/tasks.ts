import { Fault, TaskService, executionSnapshot } from "@ai-hq/core";
import { db, event } from "./database";
export const tasks = new TaskService({
  async enqueue(agentId, prompt, requestId) {
    return db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Agent" WHERE id=${agentId} FOR UPDATE`;
      const existing = await tx.task.findUnique({ where: { requestId } });
      if (existing) {
        if (existing.agentId !== agentId || existing.prompt !== prompt)
          throw new Fault("request_conflict", 409);
        return { id: existing.id };
      }
      const agent = await tx.agent.findUnique({
        where: { id: agentId },
        include: { connection: true },
      });
      const busy = await tx.run.findFirst({
        where: { task: { agentId }, state: { in: ["queued", "running"] } },
      });
      const snapshot = executionSnapshot(agent, Boolean(busy));
      const task = await tx.task.create({
        data: {
          agentId,
          prompt,
          requestId,
          run: { create: snapshot },
        },
      });
      await event(tx, task.id, "queued");
      return { id: task.id };
    });
  },
  async cancel(taskId) {
    await db.$transaction(async (tx) => {
      const changed = await tx.run.updateMany({
        where: { taskId, state: { in: ["queued", "running"] } },
        data: { state: "cancelled", finishedAt: new Date() },
      });
      if (!changed.count) throw new Fault("task_not_active", 409);
      await event(tx, taskId, "cancelled");
    });
  },
});
export const taskView = {
  id: true,
  agentId: true,
  prompt: true,
  createdAt: true,
  run: {
    select: {
      state: true,
      answer: true,
      error: true,
      provider: true,
      model: true,
      inputTokens: true,
      outputTokens: true,
      finishedAt: true,
    },
  },
} as const;
export function history(agentId?: string) {
  return db.task.findMany({
    where: { agentId },
    orderBy: { createdAt: "desc" },
    select: taskView,
    take: 100,
  });
}
