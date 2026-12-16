import {
  Fault,
  TaskService,
  executionSnapshot,
  statedPreference,
} from "@ai-hq/core";
import { db, event } from "./database";
import { decodeFiles, fileMetadata } from "./task-files";
import { remember } from "./preferences";
export const tasks = new TaskService({
  async enqueue(
    agentId,
    prompt,
    requestId,
    peerId,
    autoConsult = peerId === undefined,
    files = [],
  ) {
    const inputs = decodeFiles(files);
    return db.$transaction(async (tx) => {
      const participants = peerId ? [agentId, peerId].sort() : [agentId];
      for (const id of participants)
        await tx.$queryRaw`SELECT id FROM "Agent" WHERE id=${id} FOR UPDATE`;
      const existing = await tx.task.findUnique({
        where: { requestId },
        include: {
          consultation: { select: { peerId: true } },
          files: {
            where: { executionId: null },
            select: { name: true, digest: true },
          },
        },
      });
      if (existing) {
        if (
          existing.files.length !== inputs.length ||
          inputs.some(
            (f) =>
              !existing.files.some(
                (old) => old.name === f.name && old.digest === f.digest,
              ),
          ) ||
          existing.agentId !== agentId ||
          existing.prompt !== prompt ||
          (existing.autoConsult !== null &&
            existing.autoConsult !== autoConsult) ||
          (!existing.autoConsult && existing.consultation?.peerId !== peerId)
        )
          throw new Fault("request_conflict", 409);
        return { id: existing.id };
      }
      const participant = async (id: string) => {
        const agent = await tx.agent.findUnique({
          where: { id },
          include: { connection: true },
        });
        const busy = await tx.task.findFirst({
          where: {
            OR: [{ agentId: id }, { consultation: { peerId: id } }],
            run: { state: { in: ["queued", "running"] } },
          },
          select: { id: true },
        });
        return executionSnapshot(agent, Boolean(busy));
      };
      const snapshot = await participant(agentId);
      const peer = peerId ? await participant(peerId) : null;
      const preference = statedPreference(prompt);
      if (preference)
        await remember(tx, agentId, snapshot.connectionId, preference);
      const task = await tx.task.create({
        data: {
          agentId,
          prompt,
          autoConsult,
          requestId,
          run: { create: snapshot },
          files: { create: inputs },
          consultation:
            peer && peerId
              ? {
                  create: {
                    peerId,
                    connectionId: peer.connectionId,
                    model: peer.model,
                    instructions: peer.instructions,
                  },
                }
              : undefined,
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
  files: { select: fileMetadata, orderBy: { name: "asc" } },
  id: true,
  agentId: true,
  prompt: true,
  pythonExecutions: {
    select: {
      id: true,
      agentName: true,
      libraryReview: {
        select: { state: true, reason: true, packages: true, decidedAt: true },
      },
      source: true,
      stdout: true,
      stderr: true,
      exitCode: true,
      error: true,
    },
  },
  createdAt: true,
  consultation: {
    select: {
      peer: { select: { id: true, name: true } },
      question: true,
      reply: true,
    },
  },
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
