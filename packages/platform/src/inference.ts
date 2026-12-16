import { Fault, translateFailure, type Message } from "@ai-hq/core";
import { consult, chooseColleague } from "./consultations";
import { preferenceInstructions } from "./preferences";
import { db, event } from "./database";
import { unseal } from "./secrets";
import { registry } from "./registry";
import { executeApproved, executePython, pythonSource } from "./sandbox";
import { integrationAdapter } from "./integrations";
import { integrationForTask, executeIntegration } from "./integration-runs";
import { inputNames } from "./task-files";
import type { Wheel } from "./python-wheels";
import {
  executeStored,
  libraryInstructions,
  reportInstructions,
  requestedPython,
  pythonToolInstructions,
  pythonGrant,
  runGrantedPython,
} from "./python-tool";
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
    const resumed = await db.pythonExecution.findFirst({
      where: {
        taskId: run.taskId,
        libraryReview: { state: "director_approved" },
      },
      include: { libraryReview: true },
    });
    if (resumed?.libraryReview) {
      const result = await executeStored(
        resumed,
        resumed.libraryReview.grantId,
        resumed.libraryReview.packages as Wheel[],
        signal,
      );
      const report = JSON.stringify({ tool: "Python", ...result });
      await db.$transaction(async (tx) => {
        const state = result.exitCode === 0 ? "completed" : "failed";
        const changed = await tx.run.updateMany({
          where: { id: runId, state: "running" },
          data: {
            state,
            error: result.exitCode === 0 ? null : "sandbox_program_failed",
            answer: report,
            finishedAt: new Date(),
          },
        });
        if (!changed.count) return;
        await tx.consultation.updateMany({
          where: { taskId: run.taskId, peerId: resumed.agentId },
          data: { reply: report, answeredAt: new Date() },
        });
        await event(tx, run.taskId, state);
      });
      return;
    }
    const approved = /^\/run-approved(?:\s|$)/i.test(run.task.prompt);
    const program = run.task.prompt.slice("/run-approved".length).trim();
    if (approved && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(program))
      throw new Fault("unknown_approved_program");
    const execute = /^\/run\s+\S/i.test(run.task.prompt);
    const permission = await pythonGrant(run.task.agentId);
    if (execute && !permission && !process.env.HQ_SANDBOX_SOCKET)
      throw new Fault(
        process.env.HQ_WASI_SOCKET
          ? "python_access_required"
          : "sandbox_unavailable",
      );
    const conn = await db.connection.findUniqueOrThrow({
      where: { id: run.connectionId },
    });
    const past = await db.task.findMany({
      where: {
        agentId: run.task.agentId,
        usedIntegration: false,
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
    if (approved) {
      const result = await executeApproved(program, signal);
      answer = `Approved program: ${program}\nExit code: ${result.exitCode}\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}\n\n`;
      buffer = answer;
      await flush();
      if (result.exitCode !== 0) throw new Fault("sandbox_program_failed");
      messages[messages.length - 1] = {
        role: "user",
        content:
          run.task.prompt +
          "\nThe local runner returned the following result. Explain it briefly.\n" +
          answer,
      };
    }
    const attached = await inputNames(run.taskId);
    const provider = registry.get(run.provider);
    const input = {
      config: unseal(conn.encrypted),
      model: run.model,
      instructions: run.instructions + attached,
      messages,
      signal,
    };
    const grant =
      !attached && (await integrationForTask(run.task, provider, input));
    let executionError: string | undefined;
    if (grant) {
      try {
        answer = await executeIntegration(run.task, grant, provider, input);
      } catch (e) {
        if (e instanceof Fault) throw e;
        throw new Fault("integration_failed");
      }
      buffer = answer;
    } else {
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
      if (attached && !decision?.messages.length && !permission)
        throw new Fault("python_access_required");
      input.instructions += attached;
      if (execute)
        input.instructions +=
          "\nGenerate only a standalone Python 3 program for the current /run request. Print the result. The program runs offline." +
          (permission
            ? libraryInstructions + reportInstructions
            : " Use the standard library.");
      else if (permission && !decision?.messages.length && !approved)
        input.instructions += pythonToolInstructions;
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
      const generated = execute
        ? pythonSource(answer)
        : permission && !decision?.messages.length && !approved
          ? requestedPython(answer)
          : undefined;
      if (attached && !generated && !decision?.messages.length)
        throw new Fault("file_analysis_unexecuted");
      if (generated) {
        await flush();
        const source = generated;
        const result = permission
          ? await runGrantedPython(
              run.taskId,
              run.task.agentId,
              permission.id,
              source,
              signal,
            )
          : await executePython(source, signal);
        const report =
          "\n\nSandbox exit code: " +
          result.exitCode +
          "\nstdout:\n" +
          result.stdout +
          "\nstderr:\n" +
          result.stderr;
        answer += report;
        buffer += report;
        if (result.exitCode !== 0) executionError = "sandbox_program_failed";
      }
    }
    await flush();
    if (executionError) throw new Fault(executionError);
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
      if (
        !grant ||
        integrationAdapter(grant.integration.kind).capability === "report"
      )
        await tx.connection.update({
          where: { id: conn.id },
          data: { verifiedAt: new Date(), verifiedModel: run.model },
        });
      await event(tx, run.taskId, "completed");
    });
  } catch (e) {
    if (e instanceof Fault && e.code === "python_library_pending") return;
    const error = translateFailure(e).code;
    const state = error === "sandbox_unavailable" ? "blocked" : "failed";
    await db.$transaction(async (tx) => {
      const c = await tx.run.updateMany({
        where: { id: runId, state: "running" },
        data: { state, error, finishedAt: new Date() },
      });
      if (c.count) await event(tx, run.taskId, state, { error });
    });
  } finally {
    clearInterval(pulse);
    stop.abort();
  }
}
