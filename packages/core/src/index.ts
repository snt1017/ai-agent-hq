import type { TaskFileInput } from "./task-files";
export type Config = Record<string, string>;
export type Field = {
  key: string;
  label: string;
  type: "text" | "password" | "url";
  required?: boolean;
  hint?: string;
};
export type Message = { role: "user" | "assistant"; content: string };
export type Generation = {
  config: Config;
  model: string;
  instructions: string;
  messages: Message[];
  signal: AbortSignal;
};
export type Chunk =
  | { text: string }
  | { inputTokens?: number; outputTokens?: number };
export class Fault extends Error {
  constructor(
    readonly code: string,
    readonly status = 400,
  ) {
    super(code);
  }
}
export function required(
  value: unknown,
  code = "invalid_input",
  max = 8000,
): string {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new Fault(code);
  return value.trim();
}
export interface Provider {
  id: string;
  name: string;
  fields: Field[];
  capabilities: { streaming: boolean; usage: boolean; cancellation?: boolean };
  listModels?(config: Config, signal: AbortSignal): Promise<string[]>;
  validate(config: Config): void;
  generate(input: Generation): AsyncIterable<Chunk>;
}
export class Registry {
  private adapters = new Map<string, Provider>();
  constructor(providers: Provider[]) {
    for (const provider of providers) this.register(provider);
  }
  register(provider: Provider) {
    if (this.adapters.has(provider.id))
      throw new Error("Duplicate provider: " + provider.id);
    this.adapters.set(provider.id, provider);
  }
  get(id: string) {
    const adapter = this.adapters.get(id);
    if (!adapter) throw new Fault("unknown_provider");
    return adapter;
  }
  catalog() {
    return [...this.adapters.values()].map(
      ({ id, name, fields, capabilities, listModels }) => ({
        modelDiscovery: typeof listModels === "function",
        id,
        name,
        fields,
        capabilities,
      }),
    );
  }
}
export function validateConfig(
  provider: Pick<Provider, "fields" | "validate">,
  value: unknown,
): Config {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Fault("invalid_configuration");
  const config: Config = {};
  for (const field of provider.fields) {
    const input = (value as Record<string, unknown>)[field.key];
    if (field.required || (input !== undefined && input !== ""))
      config[field.key] = required(input, "invalid_configuration", 16000);
  }
  provider.validate(config);
  return config;
}
export function translateFailure(error: unknown): Fault {
  if (error instanceof Fault) return error;
  const e = error as {
    name?: string;
    status?: number;
    $metadata?: { httpStatusCode?: number };
  } | null;
  const status = e?.status ?? e?.$metadata?.httpStatusCode;
  if (status === 401 || status === 403)
    return new Fault("provider_unauthorized", 502);
  if (status === 429) return new Fault("provider_rate_limited", 503);
  if (status === 404) return new Fault("model_unavailable", 502);
  if (e?.name === "AbortError" || e?.name === "TimeoutError")
    return new Fault("run_interrupted", 409);
  return new Fault("provider_failed", 502);
}
export type AssignmentAgent = {
  active: boolean;
  archived: boolean;
  model: string;
  instructions: string;
  connection: { id: string; provider: string } | null;
};
export function executionSnapshot(
  agent: AssignmentAgent | null,
  hasActiveTask: boolean,
) {
  if (!agent?.connection || !agent.active || agent.archived)
    throw new Fault("agent_unavailable", 409);
  if (hasActiveTask) throw new Fault("agent_busy", 409);
  return {
    model: agent.model,
    instructions: agent.instructions,
    connectionId: agent.connection.id,
    provider: agent.connection.provider,
  };
}
export interface TaskStore {
  enqueue(
    agentId: string,
    prompt: string,
    requestId: string,
    peerId?: string,
    autoConsult?: boolean,
    files?: TaskFileInput[],
  ): Promise<{ id: string }>;
  cancel(id: string): Promise<void>;
}
export class TaskService {
  constructor(private store: TaskStore) {}
  assign(
    agentId: string,
    prompt: string,
    requestId: string,
    peerId?: string,
    autoConsult?: boolean,
    files?: TaskFileInput[],
  ) {
    if (
      autoConsult !== undefined &&
      (typeof autoConsult !== "boolean" ||
        (autoConsult && peerId !== undefined))
    )
      throw new Fault("invalid_colleague");
    if (peerId !== undefined && required(peerId) === required(agentId))
      throw new Fault("invalid_colleague");
    return this.store.enqueue(
      required(agentId),
      required(prompt, "invalid_message", 32000),
      required(requestId, "invalid_request_id", 128),
      peerId?.trim(),
      autoConsult ?? peerId === undefined,
      files,
    );
  }
  cancel(id: string) {
    return this.store.cancel(required(id));
  }
}
export interface SandboxPort {
  provision(
    runId: string,
    projectId: string,
    revision: string,
  ): Promise<string>;
  collect(
    sandboxId: string,
  ): Promise<{ diff: string; exitCode: number; artifacts: string[] }>;
  dispose(sandboxId: string): Promise<void>;
}
export interface AgentRuntime {
  execute(input: {
    sandboxId: string;
    sessionId?: string;
    objective: string;
    signal: AbortSignal;
  }): AsyncIterable<{
    type: "message" | "approval" | "session";
    value: string;
  }>;
}
export * from "./appearance";
export * from "./preferences";
export * from "./integrations";
export { pythonLibraryRequest } from "./python-libraries";
export * from "./task-files";
