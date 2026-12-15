import { Fault, required } from "@ai-hq/core";
import type { Prisma } from "@prisma/client";
import { db } from "./database";

const preferenceView = { id: true, text: true } as const;

export function preferences(agentId: string, connectionId: string) {
  return db.agentPreference.findMany({
    where: { agentId, connectionId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: preferenceView,
  });
}

// Callers hold the agent row lock before checking the limit or writing.
export async function remember(
  tx: Prisma.TransactionClient,
  agentId: string,
  connectionId: string,
  value: unknown,
) {
  const text = required(value, "invalid_preference", 500);
  const scope = { agentId, connectionId };
  const existing = await tx.agentPreference.findUnique({
    where: { agentId_connectionId_text: { ...scope, text } },
    select: preferenceView,
  });
  if (existing) return existing;
  if ((await tx.agentPreference.count({ where: scope })) >= 20)
    throw new Fault("preference_limit", 409);
  return tx.agentPreference.create({
    data: { ...scope, text },
    select: preferenceView,
  });
}

export function savePreference(
  agentId: string,
  connectionId: string,
  value: unknown,
) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Agent" WHERE id=${agentId} FOR UPDATE`;
    const agent = await tx.agent.findFirst({
      where: { id: agentId, connectionId, archived: false },
    });
    if (!agent) throw new Fault("agent_unavailable", 409);
    return remember(tx, agentId, connectionId, value);
  });
}

export async function preferenceInstructions(
  agentId: string,
  connectionId: string,
  instructions: string,
) {
  const entries = await preferences(agentId, connectionId);
  if (!entries.length) return instructions;
  return (
    instructions +
    "\nApply these saved director preferences when relevant to the current request. Later entries take precedence on the same topic.\n" +
    JSON.stringify(entries.map((entry) => entry.text))
  );
}
