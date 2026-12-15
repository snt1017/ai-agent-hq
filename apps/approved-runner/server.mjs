import { createServer } from "node:http";
import { chmod, rm } from "node:fs/promises";
import { engine, programs } from "./engine.mjs";

const socket = "/run/hq-approved/runner.sock";
const runner = engine("/var/run/docker.sock", process.env.COMPOSE_PROJECT_NAME);
const smoke = await runner.run("multiply-6x7", AbortSignal.timeout(30000));
if (smoke.exitCode !== 0 || smoke.stdout !== "42\n" || smoke.stderr)
  throw Error("Approved runner preflight failed");

// flock in the entrypoint excludes other listeners and cleanup processes.
await rm(socket, { force: true });
let busy = false;
const server = createServer(async (req, res) => {
  function finish(status, value) {
    res
      .writeHead(status, { "Content-Type": "application/json" })
      .end(JSON.stringify(value));
  }
  if (req.method !== "POST" || req.url !== "/approved") return finish(404, {});
  if (busy) return finish(503, {});
  busy = true;
  const disconnected = new AbortController();
  res.once("close", () => disconnected.abort());
  try {
    const parts = [];
    let size = 0;
    for await (const part of req) {
      size += part.length;
      if (size > 64) return finish(422, {});
      parts.push(part);
    }
    const id = Buffer.concat(parts).toString();
    if (!programs.has(id)) return finish(422, {});
    const result = await runner.run(
      id,
      AbortSignal.any([disconnected.signal, AbortSignal.timeout(30000)]),
    );
    finish(200, result);
  } catch (error) {
    console.error("Approved execution failed:", error.message);
    finish(503, {});
  } finally {
    busy = false;
  }
});
server.setTimeout(35000, (connection) => connection.destroy());
server.listen(socket, async () => {
  await chmod(socket, 0o660);
  console.log("Approved runner ready");
});
