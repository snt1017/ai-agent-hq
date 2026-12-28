import {
  Fault,
  type Generation,
  type Message,
  type Provider,
} from "@ai-hq/core";
import type { Consultation, Prisma } from "@prisma/client";
import { preferenceInstructions } from "./preferences";
import { db, event } from "./database";
import { registry } from "./registry";
import { inputNames } from "./task-files";
import { unseal } from "./secrets";

import {
  pythonGrant,
  pythonToolInstructions,
  requestedPython,
  runGrantedPython,
} from "./python-tool";

export async function collect(
  provider: Provider,
  input: Generation,
  limit: number,
) {
  let text = "";
  let inputTokens: number | undefined, outputTokens: number | undefined;
  for await (const chunk of provider.generate(input)) {
    input.signal.throwIfAborted();
    if ("text" in chunk) {
      text += chunk.text;
      if (text.length > limit) throw new Fault("output_limit");
    } else {
      if (chunk.inputTokens !== undefined) inputTokens = chunk.inputTokens;
      if (chunk.outputTokens !== undefined) outputTokens = chunk.outputTokens;
    }
  }
  if (!text.trim()) throw new Fault("empty_response");
  return { text: text.trim(), inputTokens, outputTokens };
}

export async function consult(
  peer: Consultation & { peer: { name: string; role: string } },
  provider: Provider,
  input: Generation,
) {
  const decision = await collect(
    provider,
    {
      ...input,
      instructions:
        input.instructions +
        "\nAvailable colleague: " +
        peer.peer.name +
        " (" +
        peer.peer.role +
        "). Before answering, decide whether this colleague would help. Output exactly PASS if you can answer alone. Otherwise output only one self-contained question for the colleague. Only this question will be shared.",
    },
    8000,
  );
  const messages =
    decision.text === "PASS"
      ? []
      : await exchange(peer, decision.text, input.signal);
  return {
    messages,
    inputTokens: decision.inputTokens,
    outputTokens: decision.outputTokens,
  };
}

async function exchange(
  peer: Consultation,
  question: string,
  signal: AbortSignal,
): Promise<Message[]> {
  async function record(
    kind: string,
    data:
      | { question: string; startedAt: Date }
      | {
          reply: string;
          answeredAt: Date;
          inputTokens: number | undefined;
          outputTokens: number | undefined;
        },
  ) {
    await db.$transaction(async (tx) => {
      const lock = await tx.run.updateMany({
        where: { taskId: peer.taskId, state: "running" },
        data: { heartbeat: new Date() },
      });
      if (!lock.count) throw new Fault("run_interrupted");
      await tx.consultation.update({ where: { taskId: peer.taskId }, data });
      await event(tx, peer.taskId, kind, { peerId: peer.peerId });
    });
  }
  await record("consultation_started", {
    question,
    startedAt: new Date(),
  });
  const conn = await db.connection.findUniqueOrThrow({
    where: { id: peer.connectionId },
  });
  const grant = await pythonGrant(peer.peerId);
  const attached = await inputNames(peer.taskId);
  if (attached && !grant) throw new Fault("python_access_required");
  const reply = await collect(
    registry.get(conn.provider),
    {
      config: unseal(conn.encrypted),
      model: peer.model,
      instructions:
        (await preferenceInstructions(
          peer.peerId,
          conn.id,
          peer.instructions,
        )) + (grant ? pythonToolInstructions + attached : ""),
      messages: [{ role: "user", content: question }],
      signal,
    },
    32000,
  );
  const source = grant && requestedPython(reply.text);
  if (attached && !source) throw new Fault("file_analysis_unexecuted");
  if (grant && source) {
    const result = await runGrantedPython(
      peer.taskId,
      peer.peerId,
      grant.id,
      source,
      signal,
    );
    reply.text = JSON.stringify({ tool: "Python", ...result });
    if (result.exitCode !== 0) throw new Fault("sandbox_program_failed");
  }
  await record("consultation_answered", {
    reply: reply.text,
    answeredAt: new Date(),
    inputTokens: reply.inputTokens,
    outputTokens: reply.outputTokens,
  });
  return [
    { role: "assistant", content: question },
    {
      role: "user",
      content:
        "Colleague's reply:\n" +
        reply.text +
        "\nUse this feedback to answer the director's original request.",
    },
  ];
}

type Candidate = { id: string; name: string; role: string };

function availableColleagues(agentId: string): Prisma.AgentWhereInput {
  const activeRun = { state: { in: ["queued", "running"] } };
  return {
    id: { not: agentId },
    active: true,
    archived: false,
    connectionId: { not: null },
    model: { not: "" },
    tasks: { none: { run: activeRun } },
    consultations: { none: { task: { run: activeRun } } },
  };
}

function parseChoice(text: string, candidates: Candidate[]) {
  let value: unknown;
  try {
    const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text);
    value = JSON.parse(fenced?.[1] ?? text);
  } catch {
    return;
  }
  if (
    !value ||
    typeof value !== "object" ||
    !("peerId" in value) ||
    !("question" in value) ||
    typeof value.question !== "string"
  )
    return;
  const candidate = candidates.find((p) => p.id === value.peerId);
  const question = value.question.trim();
  if (candidate && question && question.length <= 8000)
    return { candidate, question };
}

export async function chooseColleague(
  task: { id: string; agentId: string; agent: { name: string; role: string } },
  provider: Provider,
  input: Generation,
) {
  const available = availableColleagues(task.agentId);
  const candidates = await db.agent.findMany({
    where: available,
    select: {
      id: true,
      name: true,
      role: true,
      integrationGrants: {
        where: { integration: { kind: "python-wasi" } },
        take: 1,
        select: { id: true },
      },
    },
    orderBy: { id: "asc" },
  });
  if (!candidates.length) return;
  const decision = await collect(
    provider,
    {
      ...input,
      instructions: [
        input.instructions,
        "Choose a colleague only if their role can materially help with the current task. You may work independently.",
        'Return PASS to work alone, or {"peerId":"exact ID from directory","question":"one self-contained question"}. Only the question is sent to the chosen colleague.',
        "Your profile: " + JSON.stringify(task.agent),
        "Honor a named colleague when available. Delegate requests for attached-file analysis, downloadable files or a Python computation to a colleague with Python. Ask them to execute it and return the real result.",
        "Colleague directory: " +
          JSON.stringify(
            candidates.map(({ integrationGrants, ...profile }) => ({
              ...profile,
              tools: integrationGrants.length ? ["Python"] : [],
            })),
          ),
      ].join("\n"),
    },
    12000,
  );
  const choice = parseChoice(decision.text, candidates);
  const messages: Message[] = [];
  if (choice) {
    const { candidate, question } = choice;
    // Enqueue uses the same agent lock. Recheck availability after the model call.
    const peer = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Agent" WHERE id=${candidate.id} FOR UPDATE`;
      const current = await tx.agent.findFirst({
        where: {
          AND: [
            available,
            { id: candidate.id, name: candidate.name, role: candidate.role },
          ],
        },
        select: { connectionId: true, model: true, instructions: true },
      });
      if (!current?.connectionId || !current.model.trim()) return;
      const active = await tx.run.updateMany({
        where: { taskId: task.id, state: "running" },
        data: { heartbeat: new Date() },
      });
      if (!active.count) throw new Fault("run_interrupted");
      return tx.consultation.create({
        data: {
          taskId: task.id,
          peerId: candidate.id,
          model: current.model,
          connectionId: current.connectionId,
          instructions: current.instructions,
        },
      });
    });
    if (peer) messages.push(...(await exchange(peer, question, input.signal)));
  }
  return {
    messages,
    inputTokens: decision.inputTokens,
    outputTokens: decision.outputTokens,
  };
}
