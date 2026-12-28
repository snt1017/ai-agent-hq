import type { Field } from "@ai-hq/core";
import { t } from "./i18n";
export type Agent = {
  id: string;
  name: string;
  role: string;
  instructions: string;
  model: string;
  connectionId: string | null;
  active: boolean;
  conversation: {
    peerId: string;
    visiting: boolean;
    until: number | null;
  } | null;
  officeState:
    | "reserved"
    | "available"
    | "running"
    | "queued"
    | "failed"
    | "blocked"
    | "paused";
};
export type Connection = {
  id: string;
  name: string;
  provider: string;
  verifiedAt: string | null;
  verifiedModel: string | null;
};
export type Provider = {
  id: string;
  name: string;
  modelDiscovery: boolean;
  fields: Field[];
};
export type Task = {
  files: import("./files").SavedFile[];
  pythonExecutions: {
    id: string;
    agentName: string;
    libraryReview: {
      state: string;
      reason: string;
      packages: {
        pin: string;
        filename: string;
        sha256: string;
        advisories?: string[];
      }[];
      decidedAt: string | null;
    } | null;
    source: string;
    stdout: string;
    stderr: string;
    exitCode: number | null;
    error: string | null;
  }[];
  id: string;
  agentId: string;
  prompt: string;
  consultation: {
    peer: { id: string; name: string };
    question: string | null;
    reply: string | null;
  } | null;
  createdAt: string;
  run: {
    answer: string;
    state: string;
    error: string | null;
    model: string;
    provider: string;
  };
};
export type Tab = "office" | "desk" | "agents" | "connections" | "activity";
export async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
): Promise<T> {
  const r = await fetch("/api/v1/" + path, {
    method,
    headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(e.code ?? "error");
  }
  return r.json();
}
export const errorMessage = (e: unknown) =>
  t(e instanceof Error ? e.message : "error");
