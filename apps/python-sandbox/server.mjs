import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chmod, rm } from "node:fs/promises";

const socket = "/run/hq-python/runner.sock";
const limit = 32768;
function execute(source, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    // Only the read-only standard library is preopened. No inherited environment or networking.
    const child = spawn(
      "/opt/python/wasmtime",
      [
        "run",
        "-C",
        "cache=n",
        "-W",
        "fuel=2000000000",
        "-W",
        "max-memory-size=134217728",
        "--allow-precompiled",
        "--dir",
        "/opt/python/lib::/lib",
        "/opt/python/python.cwasm",
        "-I",
        "-B",
        "-",
      ],
      { env: {}, stdio: ["pipe", "pipe", "pipe"] },
    );
    const stdout = [],
      stderr = [];
    let size = 0,
      reason = "";
    const kill = (message) => {
      reason ||= message;
      child.kill("SIGKILL");
    };
    const cancel = () => kill("Execution cancelled");
    const timer = setTimeout(() => kill("Execution timed out"), 15000);
    signal.addEventListener("abort", cancel, { once: true });
    for (const [stream, parts] of [
      [child.stdout, stdout],
      [child.stderr, stderr],
    ]) {
      stream.on("data", (chunk) => {
        if (size + chunk.length > limit) {
          kill("Output limit exceeded");
          return;
        }
        size += chunk.length;
        parts.push(chunk);
      });
    }
    child.once("error", reject);
    child.once("close", (code) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      resolve({
        exitCode: reason ? 1 : (code ?? 1),
        stdout: Buffer.concat(stdout).toString(),
        stderr:
          Buffer.concat(stderr).toString() + (reason ? "\n" + reason : ""),
      });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(source);
  });
}
const probe = await execute(
  "from math import isqrt\nprint(isqrt(49))",
  new AbortController().signal,
);
if (probe.exitCode !== 0 || probe.stdout !== "7\n")
  throw Error("Python sandbox preflight failed: " + probe.stderr);
await rm(socket, { force: true });
let busy = false;
const server = createServer(async (req, res) => {
  if (req.method !== "POST" || req.url !== "/python") {
    res.writeHead(404).end();
    return;
  }
  if (busy) {
    res.writeHead(503).end();
    return;
  }
  busy = true;
  const stop = new AbortController();
  res.once("close", () => stop.abort());
  try {
    const parts = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) {
        res.writeHead(413).end();
        return;
      }
      parts.push(chunk);
    }
    if (!size) {
      res.writeHead(400).end();
      return;
    }
    const result = await execute(Buffer.concat(parts), stop.signal);
    res
      .writeHead(200, { "Content-Type": "application/json" })
      .end(JSON.stringify(result));
  } catch {
    res.writeHead(503).end();
  } finally {
    busy = false;
  }
});
server.setTimeout(20000, (s) => s.destroy());
process.umask(0o007);
server.listen(socket, async () => {
  await chmod(socket, 0o660);
  console.log("Python WASI sandbox ready");
});
