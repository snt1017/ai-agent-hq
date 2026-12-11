import assert from "node:assert/strict";
import { db, tasks, history, appearance } from "@ai-hq/platform";
const agent = await db.agent.findFirstOrThrow({ where: { name: "Ada" } });
if (process.argv[2] === "prepare") {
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
  assert.ok(runs.some((t) => t.run?.answer === "Received check persistence"));
  console.log(
    "Restart passed: history, idempotency, queued delivery and uncertain-outcome recovery.",
  );
}
await db.$disconnect();
