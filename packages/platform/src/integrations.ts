import {
  Fault,
  required,
  validateConfig,
  type IntegrationAdapter,
} from "@ai-hq/core";
import { postgresReport } from "@ai-hq/postgres-report";
import { mongoReport } from "@ai-hq/mongo-report";
import { jiraDesk } from "@ai-hq/jira-desk";
import { slackChannel } from "@ai-hq/slack-channel";
import { db } from "./database";
import { seal } from "./secrets";
import { tasks } from "./tasks";

import { httpReport } from "@ai-hq/http-report";
import { wasiPython } from "./sandbox";
const adapters: IntegrationAdapter[] = [
  httpReport,
  wasiPython,
  postgresReport,
  mongoReport,
  jiraDesk,
  slackChannel,
];
export function integrationAdapter(id: string) {
  const adapter = adapters.find((a) => a.id === id);
  if (!adapter) throw new Fault("invalid_configuration");
  return adapter;
}
const metadata = { id: true, name: true, kind: true } as const;
export async function integrationSettings() {
  return {
    catalog: adapters.map(({ id, fields, capability }) => ({
      id,
      fields,
      capability,
    })),
    integrations: await db.integration.findMany({
      select: metadata,
      orderBy: { name: "asc" },
    }),
    grants: await db.integrationGrant.findMany({
      orderBy: { createdAt: "asc" },
    }),
  };
}
export async function createIntegration(b: {
  kind: string;
  name: string;
  config: unknown;
}) {
  const adapter = integrationAdapter(b.kind);
  let encrypted: string;
  try {
    encrypted = seal(JSON.stringify(validateConfig(adapter, b.config)));
  } catch {
    throw new Fault("invalid_configuration");
  }
  return db.integration.create({
    data: {
      name: required(b.name, "invalid_configuration", 100),
      kind: adapter.id,
      encrypted,
    },
    select: metadata,
  });
}
export type GrantInput = {
  agentId: string;
  integrationId: string;
  objective?: string;
  intervalMinutes: number;
  directorLibraries?: boolean;
  publicReply?: boolean;
  slackGrantId?: string;
};
export async function grantIntegration(b: GrantInput) {
  const agent = await db.agent.findFirst({
    where: { id: required(b.agentId), archived: false },
  });
  const source = await db.integration.findUnique({
    where: { id: required(b.integrationId) },
    select: metadata,
  });
  if (!agent || !source) throw new Fault("invalid_configuration");
  const { capability } = integrationAdapter(source.kind);
  const onDemandTool = capability === "python" || capability === "notify";
  const minutes = b.intervalMinutes;
  if (
    (b.directorLibraries !== undefined &&
      (typeof b.directorLibraries !== "boolean" ||
        (b.directorLibraries && capability !== "python"))) ||
    !Number.isInteger(minutes) ||
    minutes < 0 ||
    minutes > 43200 ||
    (minutes > 0 && onDemandTool) ||
    (b.publicReply !== undefined && typeof b.publicReply !== "boolean") ||
    ((b.publicReply || b.slackGrantId) && capability !== "triage")
  )
    throw new Fault("invalid_configuration");
  if (b.slackGrantId) {
    const destination = await db.integrationGrant.findFirst({
      where: { id: b.slackGrantId, agentId: agent.id },
      include: { integration: { select: metadata } },
    });
    if (
      !destination ||
      integrationAdapter(destination.integration.kind).capability !== "notify"
    )
      throw new Fault("integration_denied", 403);
  }
  try {
    return await db.integrationGrant.create({
      data: {
        agentId: agent.id,
        integrationId: source.id,
        objective: onDemandTool
          ? ""
          : required(b.objective, "invalid_configuration", 1500),
        intervalMinutes: minutes,
        nextAt: minutes ? new Date(Date.now() + minutes * 60000) : null,
        directorLibraries: b.directorLibraries === true,
        publicReply: b.publicReply === true,
        slackGrantId: b.slackGrantId || null,
      },
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002")
      throw new Fault("grant_exists", 409);
    throw e;
  }
}
export async function triggerGrant(id: string, requestId: string) {
  const grant = await db.integrationGrant.findUnique({
    where: { id },
    include: { integration: { select: metadata } },
  });
  if (
    !grant ||
    ["notify", "python"].includes(
      integrationAdapter(grant.integration.kind).capability,
    )
  )
    throw new Fault("integration_denied", 403);
  return tasks.assign(
    grant.agentId,
    "/integration " + grant.id + " " + grant.integration.name,
    requestId,
    undefined,
    false,
  );
}
export async function scheduleIntegrations(now = new Date()) {
  const due = await db.integrationGrant.findMany({
    where: {
      nextAt: { lte: now },
      agent: { active: true, archived: false, connectionId: { not: null } },
    },
    orderBy: { nextAt: "asc" },
  });
  for (const grant of due) {
    const slot = grant.nextAt!;
    try {
      await triggerGrant(grant.id, `schedule:${grant.id}:${slot.getTime()}`);
    } catch (e) {
      if (
        e instanceof Fault &&
        ["agent_busy", "agent_unavailable", "integration_denied"].includes(
          e.code,
        )
      )
        continue;
      throw e;
    }
    await db.integrationGrant.updateMany({
      where: { id: grant.id, nextAt: slot },
      data: { nextAt: new Date(now.getTime() + grant.intervalMinutes * 60000) },
    });
  }
}
