import { Fault, required, validateConfig } from "@ai-hq/core";
import { db } from "./database";
import { registry } from "./registry";
import { seal, unseal } from "./secrets";
const connectionView = {
  id: true,
  name: true,
  provider: true,
  verifiedAt: true,
  verifiedModel: true,
} as const;
export const connections = () =>
  db.connection.findMany({
    select: connectionView,
    orderBy: { createdAt: "asc" },
  });
export async function connect(name: string, provider: string, config: unknown) {
  const data = validateConfig(registry.get(provider), config);
  return db.connection.create({
    data: {
      name: required(name, "invalid_name", 100),
      provider,
      encrypted: seal(JSON.stringify(data)),
    },
    select: connectionView,
  });
}
export async function connectionModels(id: string) {
  const conn = await db.connection.findUnique({ where: { id } });
  if (!conn) throw new Fault("unknown_connection", 404);
  const adapter = registry.get(conn.provider);
  if (!adapter.listModels) return [];
  const config = validateConfig(adapter, unseal(conn.encrypted));
  return adapter.listModels(config, AbortSignal.timeout(5000));
}
export async function agents() {
  const rows = await db.agent.findMany({
    where: { archived: false },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      consultations: {
        where: { task: { run: { state: { in: ["queued", "running"] } } } },
        take: 1,
        select: { taskId: true },
      },
      tasks: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
        select: { id: true, createdAt: true, run: { select: { state: true } } },
      },
    },
  });
  const recent = await db.consultation.findMany({
    where: {
      startedAt: { not: null },
      task: { run: { state: { in: ["running", "completed"] } } },
      OR: [
        { answeredAt: null },
        { answeredAt: { gt: new Date(Date.now() - 20000) } },
      ],
    },
    select: {
      task: { select: { id: true, agentId: true } },
      peerId: true,
      answeredAt: true,
    },
    orderBy: { startedAt: "desc" },
  });
  const conversations = new Map<
    string,
    { peerId: string; visiting: boolean; until: number | null }
  >();
  const directory = new Map(rows.map((a) => [a.id, a]));
  for (const c of recent) {
    const sender = c.task.agentId;
    const interrupted = [sender, c.peerId].some((id) => {
      const a = directory.get(id);
      if (!a?.active) return true;
      const reservation = a.consultations[0];
      const task = a.tasks[0];
      return (
        (reservation && reservation.taskId !== c.task.id) ||
        (task &&
          task.id !== c.task.id &&
          (["queued", "running"].includes(task.run?.state ?? "") ||
            (c.answeredAt && task.createdAt > c.answeredAt)))
      );
    });
    if (interrupted) continue;
    if (conversations.has(sender) || conversations.has(c.peerId)) continue;
    const until = c.answeredAt ? c.answeredAt.getTime() + 20000 : null;
    conversations.set(sender, { peerId: c.peerId, visiting: true, until });
    conversations.set(c.peerId, { peerId: sender, visiting: false, until });
  }
  return rows.map(({ tasks, consultations, ...agent }) => {
    const state = tasks[0]?.run?.state;
    const officeState =
      state === "running" || state === "queued"
        ? state
        : consultations.length
          ? "reserved"
          : !agent.active
            ? "paused"
            : state === "failed" || state === "blocked"
              ? state
              : "available";
    return {
      ...agent,
      officeState,
      conversation: conversations.get(agent.id) ?? null,
    };
  });
}
export interface AgentInput {
  name: string;
  role: string;
  instructions: string;
  model: string;
  connectionId: string;
  active?: boolean;
}
export async function saveAgent(input: AgentInput, id?: string) {
  const { name, role, instructions, model, connectionId } = input;
  const conn = await db.connection.findUnique({
    where: { id: required(connectionId) },
  });
  if (!conn) throw new Fault("unknown_connection");
  const data = {
    name: required(name, "invalid_name", 100),
    role: required(role, "invalid_role", 120),
    instructions: required(instructions),
    model: required(model, "invalid_model", 250),
    connectionId: conn.id,
    active: input.active !== false,
  };
  return id
    ? db.agent.update({ where: { id, archived: false }, data })
    : db.agent.create({ data });
}
export async function seed() {
  await db.agent.upsert({
    where: { id: "atlas" },
    update: {},
    create: {
      id: "atlas",
      name: "Atlas",
      role: "Chief of Staff",
      instructions:
        "Help the director plan and track work. Report only actions that actually occurred.",
      model: "",
      active: false,
    },
  });
}
