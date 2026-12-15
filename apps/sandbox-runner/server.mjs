// Run on the operator's sandbox host. The socket directory grants worker access.
import http from "node:http";
import { execFile, spawnSync } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import {
  chmodSync,
  existsSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const cli = promisify(execFile);
const directory = process.env.HQ_RUNNER_DIR;
if (!directory || !path.isAbsolute(directory))
  throw Error("Set HQ_RUNNER_DIR to an absolute private directory");
const socket = path.join(directory, "runner.sock");
// Keep lifecycle state outside the directory shared with the worker.
const journal = path.join(process.env.HOME, ".ai-hq-sandbox-job");
const image = process.env.HQ_PYTHON_IMAGE;
if (!/^python@sha256:[a-f0-9]{64}$/.test(image ?? ""))
  throw Error("Set HQ_PYTHON_IMAGE to a pinned Python image digest");
const run = (args, options = {}) =>
  cli("sbx", args, {
    timeout: 60000,
    killSignal: "SIGKILL",
    maxBuffer: 32768,
    ...options,
  });
let busy = false;
async function cleanup() {
  const name = readFileSync(journal, "utf8");
  if (!/^hq-job-[a-f0-9-]{36}$/.test(name))
    throw Error("Invalid runner journal");
  await run(["rm", "--force", name]);
  unlinkSync(journal);
}
if (existsSync(journal)) await cleanup();
const probe = spawnSync(
  new URL("../../scripts/sandbox-check", import.meta.url).pathname,
  [],
  { stdio: "inherit", timeout: 120000 },
);
if (probe.status !== 0) throw Error("Sandbox preflight failed");
const server = http.createServer(async (req, res) => {
  if (req.method !== "POST" || req.url !== "/python") {
    res.writeHead(404).end();
    return;
  }
  if (busy || existsSync(journal)) {
    res.writeHead(503).end();
    return;
  }
  busy = true;
  const stop = new AbortController();
  res.once("close", () => stop.abort());
  let status = 200,
    result;
  try {
    const chunks = [];
    let size = 0;
    for await (const part of req) {
      size += part.length;
      if (size > 32768) throw Error("Input too large");
      chunks.push(part);
    }
    const code = Buffer.concat(chunks);
    if (!code.length) throw Error("Empty program");
    const name = "hq-job-" + randomUUID();
    writeFileSync(journal, name, { flag: "wx", mode: 0o600 });
    await run(
      [
        "create",
        "shell",
        "--name",
        name,
        "--skills",
        "off",
        "--cpus",
        "1",
        "--memory",
        "1g",
      ],
      { cwd: directory },
    );
    stop.signal.throwIfAborted();
    // The engine may fetch the pinned image; the program itself has no network.
    const command = run(
      [
        "exec",
        "-i",
        name,
        "docker",
        "run",
        "--rm",
        "-i",
        "--network",
        "none",
        "--read-only",
        "--cap-drop",
        "ALL",
        "--security-opt",
        "no-new-privileges",
        "--pids-limit",
        "64",
        "--memory",
        "256m",
        "--cpus",
        "1",
        "--user",
        "65534:65534",
        "--tmpfs",
        "/tmp:rw,nosuid,nodev,size=32m",
        image,
        "python",
        "-I",
        "-B",
        "-",
      ],
      { signal: stop.signal },
    );
    command.child.stdin.on("error", () => {});
    command.child.stdin.end(code);
    try {
      const { stdout, stderr } = await command;
      result = { exitCode: 0, stdout, stderr };
    } catch (e) {
      if (typeof e.code !== "number" || e.killed || e.code >= 125) throw e;
      result = { exitCode: e.code, stdout: e.stdout, stderr: e.stderr };
    }
  } catch {
    status = 502;
  } finally {
    if (existsSync(journal)) {
      try {
        await cleanup();
      } catch {
        status = 503;
      }
    }
    busy = false;
  }
  res
    .writeHead(status, { "content-type": "application/json" })
    .end(
      JSON.stringify(
        status === 200 ? result : { error: "sandbox_unavailable" },
      ),
    );
});
server.requestTimeout = 15000;
process.umask(0o007);
server.listen(socket, () => {
  chmodSync(socket, 0o660);
  console.log("Sandbox runner ready");
});
