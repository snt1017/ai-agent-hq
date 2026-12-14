import {
  Fault,
  type Generation,
  type Message,
  type Provider,
} from "@ai-hq/core";
import type { Consultation } from "@prisma/client";
import { db, event } from "./database";
import { registry } from "./registry";
import { unseal } from "./secrets";

async function collect(provider: Provider, input: Generation, limit: number) {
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
  const messages: Message[] = [];
  if (decision.text !== "PASS") {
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
      question: decision.text,
      startedAt: new Date(),
    });
    const conn = await db.connection.findUniqueOrThrow({
      where: { id: peer.connectionId },
    });
    const reply = await collect(
      registry.get(conn.provider),
      {
        config: unseal(conn.encrypted),
        model: peer.model,
        instructions: peer.instructions,
        messages: [{ role: "user", content: decision.text }],
        signal: input.signal,
      },
      32000,
    );
    await record("consultation_answered", {
      reply: reply.text,
      answeredAt: new Date(),
      inputTokens: reply.inputTokens,
      outputTokens: reply.outputTokens,
    });
    messages.push(
      { role: "assistant", content: decision.text },
      {
        role: "user",
        content:
          "Colleague's reply:\n" +
          reply.text +
          "\nUse this feedback to answer the director's original request.",
      },
    );
  }
  return {
    messages,
    inputTokens: decision.inputTokens,
    outputTokens: decision.outputTokens,
  };
}
