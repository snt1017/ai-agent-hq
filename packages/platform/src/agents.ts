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
export const agents = () =>
  db.agent.findMany({
    where: { archived: false },
    orderBy: { createdAt: "asc" },
  });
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
