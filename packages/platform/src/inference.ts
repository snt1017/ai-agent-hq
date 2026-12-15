import { Fault, translateFailure, type Message } from "@ai-hq/core";
import { consult, chooseColleague } from "./consultations";
import { preferenceInstructions } from "./preferences";
import { db, event } from "./database";
import { unseal } from "./secrets";
import { registry } from "./registry";
export async function runTask(runId: string) {
  const run = await db.run.findUniqueOrThrow({
    where: { id: runId },
    include: {
      task: {
        include: {
          agent: { select: { name: true, role: true } },
          consultation: {
            include: { peer: { select: { name: true, role: true } } },
          },
        },
      },
    },
  });
  const claimed = await db.$transaction(async (tx) => {
    const c = await tx.run.updateMany({
      where: { id: runId, state: "queued" },
      data: { state: "running", heartbeat: new Date() },
    });
    if (c.count) await event(tx, run.taskId, "running");
    return c.count;
  });
  if (!claimed) return;
  const stop = new AbortController();
  const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(180000)]);
  const pulse = setInterval(() => {
    void db.run
      .updateMany({
        where: { id: runId, state: "running" },
        data: { heartbeat: new Date() },
      })
      .then((r) => {
        if (!r.count) stop.abort();
      })
      .catch(() => stop.abort());
  }, 1500);
  try {
    const conn = await db.connection.findUniqueOrThrow({
      where: { id: run.connectionId },
    });
    const past = await db.task.findMany({
      where: {
        agentId: run.task.agentId,
        createdAt: { lt: run.task.createdAt },
        run: { state: "completed", connectionId: conn.id },
      },
      select: { prompt: true, run: { select: { answer: true } } },
      orderBy: { createdAt: "desc" },
      take: 25,
    });
    const messages: Message[] = past.reverse().flatMap((t) => [
      { role: "user", content: t.prompt },
      { role: "assistant", content: t.run!.answer },
    ]);
    messages.push({ role: "user", content: run.task.prompt });
    let answer = "";
    let buffer = "";
    let lastFlush = 0;
    let inputTokens: number | undefined;
    let outputTokens: number | undefined;
    async function flush() {
      if (!buffer) return;
      const delta = buffer;
      buffer = "";
      lastFlush = Date.now();
      await db.$transaction(async (tx) => {
        const c = await tx.run.updateMany({
          where: { id: runId, state: "running" },
          data: { answer },
        });
        if (!c.count) throw new Fault("run_interrupted");
        await event(tx, run.taskId, "message_delta", { text: delta });
      });
    }
    const provider = registry.get(run.provider);
    const input = {
      config: unseal(conn.encrypted),
      model: run.model,
      instructions: run.instructions,
      messages,
      signal,
    };
    const peer = run.task.consultation;
    const decision = peer
      ? await consult(peer, provider, input)
      : run.task.autoConsult
        ? await chooseColleague(run.task, provider, input)
        : undefined;
    if (decision) {
      messages.push(...decision.messages);
      inputTokens = decision.inputTokens;
      outputTokens = decision.outputTokens;
    }
    input.instructions = await preferenceInstructions(
      run.task.agentId,
      conn.id,
      run.instructions,
    );
    for await (const chunk of provider.generate(input)) {
      if ("text" in chunk) {
        answer += chunk.text;
        buffer += chunk.text;
        if (answer.length > 1000000) throw new Fault("output_limit");
        if (Date.now() - lastFlush > 150) await flush();
      } else {
        if (chunk.inputTokens !== undefined)
          inputTokens = (decision?.inputTokens ?? 0) + chunk.inputTokens;
        if (chunk.outputTokens !== undefined)
          outputTokens = (decision?.outputTokens ?? 0) + chunk.outputTokens;
      }
    }
    await flush();
    if (!answer.trim()) throw new Fault("empty_response");
    await db.$transaction(async (tx) => {
      const c = await tx.run.updateMany({
        where: { id: runId, state: "running" },
        data: {
          state: "completed",
          answer,
          inputTokens,
          outputTokens,
          finishedAt: new Date(),
        },
      });
      if (!c.count) return;
      await tx.connection.update({
        where: { id: conn.id },
        data: { verifiedAt: new Date(), verifiedModel: run.model },
      });
      await event(tx, run.taskId, "completed");
    });
  } catch (e) {
    const error = translateFailure(e).code;
    await db.$transaction(async (tx) => {
      const c = await tx.run.updateMany({
        where: { id: runId, state: "running" },
        data: { state: "failed", error, finishedAt: new Date() },
      });
      if (c.count) await event(tx, run.taskId, "failed", { error });
    });
  } finally {
    clearInterval(pulse);
    stop.abort();
  }
}
