import { Queue, Worker } from "bullmq";
import { db, event } from "./database";
import { env } from "./secrets";
import { runTask } from "./inference";
import { scheduleIntegrations } from "./integrations";
export function startWorker() {
  const url = new URL(env("VALKEY_URL"));
  if (
    !["redis:", "rediss:"].includes(url.protocol) ||
    !/^\/?\d*$/.test(url.pathname)
  )
    throw new Error("Invalid Valkey URL");
  const connection = {
    db: Number(url.pathname.slice(1) || 0),
    host: url.hostname,
    port: Number(url.port || 6379),
    username: decodeURIComponent(url.username) || undefined,
    password: decodeURIComponent(url.password) || undefined,
    tls: url.protocol === "rediss:" ? {} : undefined,
    maxRetriesPerRequest: null,
  };
  const queue = new Queue("inference", { connection });
  const worker = new Worker("inference", (job) => runTask(job.data.id), {
    connection,
    concurrency: 4,
  });
  worker.on("error", () => console.error("worker_connection_error"));
  queue.on("error", () => console.error("queue_connection_error"));
  let busy = false;
  let nextScheduleCheck = 0;
  async function dispatch() {
    if (busy) return;
    busy = true;
    try {
      if (Date.now() >= nextScheduleCheck) {
        nextScheduleCheck = Date.now() + 10000;
        await scheduleIntegrations().catch(() =>
          console.error("schedule_unavailable"),
        );
      }
      const stale = {
        state: "running",
        heartbeat: { lt: new Date(Date.now() - 60000) },
      };
      for (const run of await db.run.findMany({ where: stale, take: 100 })) {
        await db.$transaction(async (tx) => {
          const c = await tx.run.updateMany({
            where: { id: run.id, ...stale },
            data: { state: "blocked", error: "interrupted_outcome_unknown" },
          });
          if (c.count) await event(tx, run.taskId, "blocked");
        });
      }
      for (const run of await db.run.findMany({
        where: { state: "queued" },
        orderBy: { createdAt: "asc" },
        take: 100,
      })) {
        await queue.add(
          "infer",
          { id: run.id },
          { jobId: run.id, removeOnComplete: true, removeOnFail: true },
        );
      }
    } catch {
      console.error("dispatch_unavailable");
    } finally {
      busy = false;
    }
  }
  const timer = setInterval(() => void dispatch(), 1000);
  void dispatch();
  return async () => {
    clearInterval(timer);
    await worker.close();
    await queue.close();
    await db.$disconnect();
  };
}
