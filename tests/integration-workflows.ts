import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Fault, type Provider } from "@ai-hq/core";
import {
  db,
  registry,
  decideLibrary,
  tasks,
  createIntegration,
  grantIntegration,
  integrationSettings,
  scheduleIntegrations,
  triggerGrant,
} from "@ai-hq/platform";
import { runGrantedPython } from "../packages/platform/src/python-tool";
import { runTask } from "../packages/platform/src/inference";
import { httpReport } from "../connectors/http-report/src/index";
import { fixture } from "./fixture";

const testProvider: Provider = {
  ...fixture,
  async *generate(input) {
    if (
      input.instructions.startsWith("Review a Python library request as Atlas")
    ) {
      yield {
        text: input.messages[0].content.includes("uncertain")
          ? "ESCALATE"
          : "APPROVE",
      };
    } else if (input.messages.at(-1)?.content.startsWith("/run review")) {
      yield {
        text:
          "# hq-requires: six==1.17.0\nimport six\nprint(six.__version__)" +
          (input.messages.at(-1)?.content.includes("uncertain")
            ? " # uncertain"
            : ""),
      };
    } else if (input.instructions.startsWith("Select one data source")) {
      const list = JSON.parse(input.instructions.split("Sources: ")[1]);
      yield {
        text:
          list.find((g: { name: string }) => g.name === "Orders")?.id ?? "PASS",
      };
    } else if (input.instructions.startsWith("Classify this service request")) {
      yield {
        text: input.messages[0].content.includes("Missing details")
          ? "ASK"
          : "ESCALATE",
      };
    } else yield { text: input.messages.at(-1)!.content };
  },
};
registry.register(testProvider);
const ada = await db.agent.findFirstOrThrow({ where: { name: "Ada" } });
const agent = await db.agent.create({
  data: {
    name: "Integration tester",
    role: "Analyst",
    instructions: "Summarize",
    model: ada.model,
    connectionId: ada.connectionId,
  },
});
const agentId = agent.id;
async function source(
  kind: string,
  name: string,
  config: Record<string, string>,
) {
  return createIntegration({ kind, name, config });
}
async function grant(integrationId: string, intervalMinutes = 0, more = {}) {
  return grantIntegration({
    agentId,
    integrationId,
    intervalMinutes,
    objective: "Review new orders and requests",
    ...more,
  });
}
async function finish(job: { id: string }) {
  const r = await db.run.findUniqueOrThrow({ where: { taskId: job.id } });
  await runTask(r.id);
  return db.run.findUniqueOrThrow({ where: { id: r.id } });
}
const realFetch = globalThis.fetch;
let comments = 0,
  slacks = 0;
const sends: string[] = [];
try {
  const tool = await source("python-wasi", "Office Python", {});
  const allowed = await grant(tool.id);
  const signal = AbortSignal.timeout(10000);
  await assert.rejects(
    runGrantedPython("unassigned", ada.id, allowed.id, "print(1)", signal),
    /integration_denied/,
  );
  await assert.rejects(
    runGrantedPython("unassigned", agentId, allowed.id, "print(1)", signal),
    /run_interrupted/,
  );
  await db.agent.update({
    where: { id: "atlas" },
    data: {
      connectionId: agent.connectionId,
      model: agent.model,
      active: true,
    },
  });
  const checked = await finish(
    await tasks.assign(
      agentId,
      "/run review uncertain",
      randomUUID(),
      undefined,
      false,
    ),
  );
  assert.equal(checked.error, "python_library_pending");
  const review = await db.pythonLibraryReview.findFirstOrThrow({
    where: { execution: { taskId: checked.taskId } },
  });
  assert.equal(review.reason, "atlas_escalated");
  await Promise.all([
    decideLibrary(review.executionId, "deny"),
    decideLibrary(review.executionId, "deny"),
  ]);
  await assert.rejects(
    decideLibrary(review.executionId, "approve"),
    /library_review_closed/,
  );
  assert.equal(
    (
      await db.pythonExecution.findUniqueOrThrow({
        where: { id: review.executionId },
      })
    ).exitCode,
    null,
  );
  const safe = await finish(
    await tasks.assign(
      agentId,
      "/run review version",
      randomUUID(),
      undefined,
      false,
    ),
  );
  assert.equal(safe.state, "completed");
  assert.equal(
    (
      await db.pythonExecution.findFirstOrThrow({
        where: { taskId: safe.taskId },
      })
    ).stdout,
    "1.17.0\n",
  );
  assert.equal(
    (
      await db.pythonLibraryReview.findFirstOrThrow({
        where: { execution: { taskId: safe.taskId } },
      })
    ).state,
    "atlas_approved",
  );
  await db.integrationGrant.delete({ where: { id: allowed.id } });
  await assert.rejects(
    runGrantedPython("unassigned", agentId, allowed.id, "print(1)", signal),
    /integration_denied/,
  );
  const pgUri = new URL(process.env.DATABASE_URL!);
  pgUri.searchParams.set("sslmode", "disable");
  const pg = await source("postgres-report", "Orders", {
    uri: pgUri.href,
    schema: "public",
    relation: "Agent",
    columns: "name",
  });
  const read = await grant(pg.id, 1);
  const due = new Date(Date.now() + 65000);
  await Promise.all([scheduleIntegrations(due), scheduleIntegrations(due)]);
  const slots = await db.task.findMany({
    where: { requestId: { startsWith: "schedule:" + read.id + ":" } },
  });
  assert.equal(slots.length, 1);
  const report = await finish(slots[0]);
  assert.equal(report.state, "completed");
  assert.match(report.answer, /Integration tester/);
  assert.ok(!report.answer.includes("password"));
  const natural = await finish(
    await tasks.assign(agentId, "Summarize today's orders", randomUUID()),
  );
  assert.match(natural.answer, /Integration tester/);
  const denied = await finish(
    await tasks.assign(ada.id, "/integration " + read.id, randomUUID()),
  );
  assert.equal(denied.error, "integration_denied");
  const mongo = await source("mongo-report", "Totals", {
    uri: "mongodb://mongo-test:27017",
    database: "reports",
    collection: "orders",
    columns: "total",
  });
  const mg = await grant(mongo.id);
  const totals = await finish(await triggerGrant(mg.id, randomUUID()));
  assert.equal(totals.state, "completed");
  assert.match(totals.answer, /42/);
  assert.ok(!totals.answer.includes("privateNote"));
  assert.throws(
    () =>
      httpReport.validate({
        origin: "https://example.test",
        endpoints: "orders //different.test/private",
      }),
    Fault,
  );
  const api = await source("http-report", "API", {
    origin: "https://ops.example.test",
    endpoints: "orders /orders\ntotals /totals",
    header: "Authorization",
    credential: "Bearer test-only",
  });
  const ag = await grant(api.id);
  let uncertain = false;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === "ops.example.test") {
      assert.equal(
        new Headers(init?.headers).get("Authorization"),
        "Bearer test-only",
      );
      assert.equal(init?.redirect, "error");
      return Response.json({ path: url.pathname });
    }
    if (url.hostname === "hooks.slack.com") {
      slacks++;
      sends.push(String(init?.body));
      return new Response("ok");
    }
    assert.equal(url.hostname, "example.atlassian.net");
    if (url.pathname.endsWith("/issue"))
      return Response.json({
        values: (uncertain ? [3] : [1, 2]).map((id) => ({
          id: String(id),
          fields: { summary: "Test" },
        })),
        isLastPage: true,
      });
    if (url.pathname.endsWith("/comment")) {
      comments++;
      sends.push(String(init?.body));
      if (uncertain) throw Error("unknown");
      return Response.json({});
    }
    const id = url.pathname.split("/").at(-1);
    return Response.json({
      serviceDeskId: "1",
      issueKey: "SUP-" + id,
      createdDate: { epochMillis: Date.now() + 10000 },
      requestFieldValues: [
        {
          fieldId: "description",
          value: id === "2" ? "Needs team review" : "Missing details",
        },
      ],
    });
  };
  const custom = await finish(await triggerGrant(ag.id, randomUUID()));
  assert.match(custom.answer, /\/orders/);
  assert.match(custom.answer, /\/totals/);
  assert.ok(!custom.answer.includes("Bearer"));
  const channel = await source("slack-channel", "Support channel", {
    webhook: "https://hooks.slack.com/services/T/B/fixture",
  });
  const slack = await grant(channel.id);
  const jira = await source("jira-desk", "New support requests", {
    site: "https://example.atlassian.net",
    desk: "1",
    queue: "2",
    email: "test@example.test",
    token: "jira-test-secret",
    question: "What steps reproduce the problem?",
  });
  await assert.rejects(
    grantIntegration({
      agentId: ada.id,
      integrationId: jira.id,
      intervalMinutes: 0,
      objective: "Check",
      slackGrantId: slack.id,
    }),
    /integration_denied/,
  );
  const jg = await grant(jira.id, 0, {
    publicReply: true,
    slackGrantId: slack.id,
  });
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await finish(await triggerGrant(jg.id, randomUUID()))).state,
      "completed",
    );
  assert.equal(comments, 1);
  assert.equal(slacks, 1);
  assert.match(sends.join(" "), /What steps reproduce/);
  assert.match(sends.join(" "), /SUP-2/);
  uncertain = true;
  assert.equal(
    (await finish(await triggerGrant(jg.id, randomUUID()))).error,
    "delivery_uncertain",
  );
  assert.match(
    (await finish(await triggerGrant(jg.id, randomUUID()))).answer,
    /verify previous delivery/,
  );
  assert.equal(comments, 2);
  const settings = JSON.stringify(await integrationSettings());
  assert.ok(!settings.includes("jira-test-secret"));
  assert.ok(!settings.includes("Bearer test-only"));
  const queued = await triggerGrant(ag.id, randomUUID());
  await db.integrationGrant.delete({ where: { id: ag.id } });
  assert.equal((await finish(queued)).error, "integration_denied");
  console.log(
    "Integration workflows passed with real PostgreSQL and MongoDB and simulated HTTP, Jira and Slack transports.",
  );
} finally {
  globalThis.fetch = realFetch;
  await db.integrationGrant.deleteMany({ where: { agentId } });
  await db.$disconnect();
}
