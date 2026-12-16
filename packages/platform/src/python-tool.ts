import { Fault } from "@ai-hq/core";
import { db, event } from "./database";
import { pythonSource, wasiPython } from "./sandbox";

export const pythonToolInstructions =
  "\nYou have an offline Python execution tool. When asked to compute, run, or verify something using Python, call it by returning only <run_python> followed by a standalone Python program and </run_python>. Print the answer. The worker executes it and records the actual result. For other requests answer normally.";

export function requestedPython(text: string) {
  const call = /^\s*<run_python>([\s\S]+)<\/run_python>\s*$/.exec(text);
  if (call) return pythonSource(call[1]);
}
export function pythonGrant(agentId: string) {
  return db.integrationGrant.findFirst({
    where: {
      agentId,
      agent: { active: true, archived: false },
      integration: { kind: wasiPython.id },
    },
    select: { id: true },
  });
}
export async function runGrantedPython(
  taskId: string,
  agentId: string,
  grantId: string,
  source: string,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const execution = await db.$transaction(async (tx) => {
    const grant = await tx.integrationGrant.findFirst({
      where: {
        id: grantId,
        agentId,
        agent: { active: true, archived: false },
        integration: { kind: wasiPython.id },
      },
      select: { agent: { select: { name: true } } },
    });
    if (!grant) throw new Fault("integration_denied", 403);
    const active = await tx.run.updateMany({
      where: {
        taskId,
        state: "running",
        task: { OR: [{ agentId }, { consultation: { peerId: agentId } }] },
      },
      data: { heartbeat: new Date() },
    });
    if (!active.count) throw new Fault("run_interrupted");
    const row = await tx.pythonExecution.create({
      data: { taskId, agentId, agentName: grant.agent.name, source },
    });
    await event(tx, taskId, "python_submitted", { agentId });
    return row;
  });
  try {
    const result = await wasiPython.execute(source, signal);
    const output = {
      exitCode: result.exitCode,
      stdout: result.stdout.replaceAll("\0", "\\0"),
      stderr: result.stderr.replaceAll("\0", "\\0"),
    };
    await db.$transaction(async (tx) => {
      await tx.pythonExecution.update({
        where: { id: execution.id },
        data: output,
      });
      await event(tx, taskId, "python_finished", {
        agentId,
        exitCode: output.exitCode,
      });
    });
    return output;
  } catch (e) {
    await db.pythonExecution.update({
      where: { id: execution.id },
      data: { error: "sandbox_unavailable" },
    });
    throw e;
  }
}
