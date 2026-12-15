import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixture } from "./fixture";
import { runTask } from "../packages/platform/src/inference";
import assert from "node:assert/strict";
import {
  db,
  tasks,
  history,
  appearance,
  preferences,
  registry,
  preferenceInstructions,
  savePreference,
} from "@ai-hq/platform";
const agent = await db.agent.findFirstOrThrow({ where: { name: "Ada" } });
if (process.argv[2] === "prepare") {
  const vale = await db.agent.findFirstOrThrow({ where: { name: "Vale" } });
  const sage = await db.agent.findFirstOrThrow({ where: { name: "Sage" } });
  const reserved = await tasks.assign(
    vale.id,
    "Ask for feedback",
    "consultation-retry",
    sage.id,
  );
  assert.equal(
    (
      await tasks.assign(
        vale.id,
        "Ask for feedback",
        "consultation-retry",
        sage.id,
      )
    ).id,
    reserved.id,
  );
  await assert.rejects(
    tasks.assign(vale.id, "Ask for feedback", "consultation-retry"),
    /request_conflict/,
  );
  await assert.rejects(
    tasks.assign(sage.id, "Start more work", "peer-is-reserved"),
    /agent_busy/,
  );
  await tasks.cancel(reserved.id);
  const released = await tasks.assign(
    sage.id,
    "Available again",
    "peer-is-released",
  );
  await tasks.cancel(released.id);
  registry.register(fixture);
  const runnerDir = await mkdtemp(join(tmpdir(), "hq-worker-"));
  const socket = join(runnerDir, "runner.sock");
  const server = createServer(async (req, res) => {
    let code = "";
    for await (const part of req) code += part;
    res
      .writeHead(
        (req.url === "/python" && code === "print(42)") ||
          (req.url === "/approved" && code === "multiply-6x7")
          ? 200
          : 422,
      )
      .end(JSON.stringify({ exitCode: 0, stdout: "42\n", stderr: "" }));
  });
  await new Promise<void>((resolve) => server.listen(socket, resolve));
  process.env.HQ_SANDBOX_SOCKET = socket;
  try {
    const task = await tasks.assign(
      sage.id,
      "/run Print forty-two",
      "sandbox-workflow",
      undefined,
      false,
    );
    const run = await db.run.findUniqueOrThrow({ where: { taskId: task.id } });
    await runTask(run.id);
    const saved = await db.run.findUniqueOrThrow({ where: { id: run.id } });
    assert.equal(saved.state, "completed");
    assert.match(saved.answer, /Sandbox exit code: 0\nstdout:\n42/);
    delete process.env.HQ_SANDBOX_SOCKET;
    process.env.HQ_APPROVED_SOCKET = socket;
    for (const [command, state, failure] of [
      ["/run-approved multiply-6x7", "completed", null],
      ["/run-approved unknown", "failed", "unknown_approved_program"],
      [
        "/run-approved multiply-6x7 --privileged",
        "failed",
        "unknown_approved_program",
      ],
      ["/run Print forty-two", "blocked", "sandbox_unavailable"],
    ] as const) {
      const assigned = await tasks.assign(
        sage.id,
        command,
        "approved-" + command,
        undefined,
        false,
      );
      const assignedRun = await db.run.findUniqueOrThrow({
        where: { taskId: assigned.id },
      });
      await runTask(assignedRun.id);
      const result = await db.run.findUniqueOrThrow({
        where: { id: assignedRun.id },
      });
      assert.equal(result.state, state);
      assert.equal(result.error, failure);
      if (state === "completed") {
        assert.match(
          result.answer,
          /^Approved program: multiply-6x7\nExit code: 0\nstdout:\n42/,
        );
        assert.equal(result.outputTokens, 3);
      }
    }
  } finally {
    delete process.env.HQ_APPROVED_SOCKET;
    delete process.env.HQ_SANDBOX_SOCKET;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(runnerDir, { recursive: true, force: true });
  }
  for (let i = 0; i < 30; i++) {
    const task = await tasks.assign(
      agent.id,
      "Status update",
      "preference-turn-" + i,
      undefined,
      false,
    );
    const run = await db.run.findUniqueOrThrow({ where: { taskId: task.id } });
    await runTask(run.id);
    assert.equal(
      (await db.run.findUniqueOrThrow({ where: { id: run.id } })).state,
      "completed",
    );
  }
  assert.deepEqual(await preferences(vale.id, agent.connectionId!), []);
  assert.equal(
    await preferenceInstructions(agent.id, "another-connection", "Role"),
    "Role",
  );
  const peerPreference = "Start with the release checklist.";
  const saved = await savePreference(
    vale.id,
    vale.connectionId!,
    peerPreference,
  );
  assert.deepEqual(
    await savePreference(vale.id, vale.connectionId!, peerPreference),
    saved,
  );
  const peerTask = await tasks.assign(
    sage.id,
    "Check the release format",
    "peer-preference",
    vale.id,
  );
  const peerRun = await db.run.findUniqueOrThrow({
    where: { taskId: peerTask.id },
  });
  await runTask(peerRun.id);
  assert.equal(
    (
      await db.consultation.findUniqueOrThrow({
        where: { taskId: peerTask.id },
      })
    ).reply,
    peerPreference,
  );
  const one = await tasks.assign(agent.id, "recover queued work", "recovery");
  const two = await tasks.assign(agent.id, "recover queued work", "recovery");
  assert.equal(one.id, two.id);
  await assert.rejects(tasks.assign(agent.id, "different", "recovery"));
  const conn = await db.connection.findUniqueOrThrow({
    where: { id: agent.connectionId! },
  });
  await db.task.create({
    data: {
      agentId: agent.id,
      prompt: "unknown external outcome",
      requestId: "interrupted",
      run: {
        create: {
          connectionId: conn.id,
          model: agent.model,
          provider: conn.provider,
          instructions: "",
          state: "running",
          heartbeat: new Date(0),
        },
      },
    },
  });
} else {
  const exchange = await db.consultation.findFirstOrThrow({
    where: { task: { agentId: agent.id }, reply: { not: null } },
  });
  assert.equal(
    exchange.reply,
    "Received Which accessibility checks apply to this form?",
  );
  const original = await db.task.findUniqueOrThrow({
    where: { id: exchange.taskId },
  });
  assert.equal(original.autoConsult, true);
  assert.equal(
    (await tasks.assign(agent.id, original.prompt, original.requestId)).id,
    original.id,
  );
  await assert.rejects(
    tasks.assign(
      agent.id,
      original.prompt,
      original.requestId,
      exchange.peerId,
    ),
    /request_conflict/,
  );
  await assert.rejects(
    tasks.assign(
      agent.id,
      original.prompt,
      original.requestId,
      undefined,
      false,
    ),
    /request_conflict/,
  );
  assert.deepEqual(
    (await preferences(agent.id, agent.connectionId!)).map((p) => p.text),
    ["Me gusta que uses listas cortas."],
  );
  const style = await appearance();
  assert.equal(style.desks, 20);
  assert.equal(style.brand, "Juniper Studio");
  for (let i = 0; i < 100; i++) {
    const runs = await history(agent.id);
    if (
      runs.some((t) => t.run?.answer === "Received recover queued work") &&
      runs.some((t) => t.run?.state === "blocked")
    )
      break;
    await new Promise((r) => setTimeout(r, 300));
  }
  const runs = await history(agent.id);
  assert.equal(
    runs.filter((t) => t.prompt === "recover queued work").length,
    1,
  );
  assert.equal(
    runs.find((t) => t.prompt === "unknown external outcome")?.run?.state,
    "blocked",
  );
  assert.equal(
    runs.find((t) => t.prompt === "recover queued work")?.run?.state,
    "completed",
  );
  assert.equal(
    runs.find((t) => t.prompt === "recover queued work")?.run?.answer,
    "Received recover queued work",
  );
  assert.ok(runs.some((t) => t.run?.answer === "Received check persistence"));
  console.log(
    "Restart passed: history, idempotency, queued delivery and uncertain-outcome recovery.",
  );
}
await db.$disconnect();
