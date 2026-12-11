import assert from "node:assert/strict";
import { db, tasks, registry, startWorker, history } from "@ai-hq/platform";
import { fixture } from "./fixture";
registry.register(fixture);
const database = await db.$queryRaw<
  { name: string }[]
>`SELECT current_database() AS name`;
assert.equal(database[0].name, "hq_restored");
const agent = await db.agent.findFirstOrThrow({ where: { name: "Ada" } });
const job = await tasks.assign(
  agent.id,
  "external endpoint check",
  "external-endpoints",
);
const close = startWorker();
try {
  let answer: string | undefined;
  for (let i = 0; i < 100; i++) {
    const task = (await history(agent.id)).find((t) => t.id === job.id);
    if (task?.run?.state === "completed") {
      answer = task.run.answer;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.equal(answer, "Received external endpoint check");
} finally {
  await close();
}
console.log(
  "External PostgreSQL and Valkey endpoints processed a new task from a restored database.",
);
