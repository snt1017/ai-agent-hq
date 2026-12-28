import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chmod, mkdtemp, writeFile, rm } from "node:fs/promises";

import { prepareFiles, collectFiles } from "./job-files.mjs";

const socket = "/run/hq-python/runner.sock";
const limit = 32768;
function execute(source, signal, wheelDir, count = 0, workDir) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    // Each guest sees the standard library and its own approved wheel directory.
    const child = spawn(
      "/opt/python/wasmtime",
      [
        "run",
        "-C",
        "cache=n",
        "-W",
        count || workDir ? "fuel=8000000000" : "fuel=2000000000",
        "-W",
        "max-memory-size=134217728",
        "--allow-precompiled",
        "--dir",
        "/opt/python/lib::/lib",
        ...(wheelDir ? ["--dir", wheelDir + "::/wheels"] : []),
        ...(workDir
          ? [
              "--dir",
              workDir + "/inputs::/inputs",
              "--dir",
              workDir + "/outputs::/outputs",
            ]
          : []),
        "/opt/python/python.cwasm",
        "-I",
        "-B",
        ...(count
          ? [
              "-c",
              "import sys; sys.path.extend([f'/wheels/{i}.whl' for i in range(" +
                count +
                ")]); exec(compile(sys.stdin.buffer.read(), '<stdin>', 'exec'))",
            ]
          : ["-"]),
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
async function cleanupWheels(directory) {
  if (!directory) return;
  await chmod(directory, 0o700);
  await rm(directory, { recursive: true, force: true });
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
  if (
    req.method !== "POST" ||
    !["/python", "/python/wheels", "/python/files"].includes(req.url)
  ) {
    res.writeHead(404).end();
    return;
  }
  if (busy) {
    res.writeHead(503).end();
    return;
  }
  busy = true;
  let wheelDir;
  let workDir;
  const withFiles = req.url === "/python/files";
  const withWheels = req.url === "/python/wheels";
  const stop = new AbortController();
  res.once("close", () => stop.abort());
  try {
    const parts = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (
        size >
        (withFiles ? 13 * 1024 * 1024 : withWheels ? 6 * 1024 * 1024 : limit)
      ) {
        res.writeHead(413).end();
        return;
      }
      parts.push(chunk);
    }
    if (!size) {
      res.writeHead(400).end();
      return;
    }
    let source = Buffer.concat(parts);
    let count = 0;
    if (withWheels || withFiles) {
      const job = JSON.parse(source.toString());
      if (
        typeof job.source !== "string" ||
        Buffer.byteLength(job.source) > limit ||
        !Array.isArray(job.wheels) ||
        (!withFiles && !job.wheels.length) ||
        job.wheels.length > 4 ||
        job.wheels.some((w) => typeof w !== "string" || w.length > 1398104)
      ) {
        res.writeHead(400).end();
        return;
      }
      source = Buffer.from(job.source);
      count = job.wheels.length;
      if (withFiles) {
        workDir = await mkdtemp("/tmp/files-");
        await prepareFiles(workDir, job.inputs);
      }
      if (count) wheelDir = await mkdtemp("/tmp/job-");
      for (const [i, wheel] of job.wheels.entries()) {
        await writeFile(
          wheelDir + "/" + i + ".whl",
          Buffer.from(wheel, "base64"),
          { mode: 0o400 },
        );
      }
    }
    if (wheelDir) await chmod(wheelDir, 0o500);
    const result = await execute(source, stop.signal, wheelDir, count, workDir);
    if (withFiles) {
      result.files = [];
      if (result.exitCode === 0) {
        try {
          result.files = await collectFiles(workDir);
        } catch {
          result.exitCode = 1;
          result.stderr +=
            "\nOutput collection failed. Use up to six regular files in /outputs, totalling at most 5 MiB.";
        }
      }
    }
    if (workDir) {
      await chmod(workDir + "/inputs", 0o700);
      await rm(workDir, { recursive: true, force: true });
      workDir = undefined;
    }
    await cleanupWheels(wheelDir);
    wheelDir = undefined;
    res
      .writeHead(200, { "Content-Type": "application/json" })
      .end(JSON.stringify(result));
  } catch {
    res.writeHead(503).end();
  } finally {
    if (workDir) {
      await chmod(workDir + "/inputs", 0o700).catch(() => {});
      await rm(workDir, { recursive: true, force: true });
    }
    await cleanupWheels(wheelDir);
    busy = false;
  }
});
server.setTimeout(20000, (s) => s.destroy());
process.umask(0o007);
server.listen(socket, async () => {
  await chmod(socket, 0o660);
  console.log("Python WASI sandbox ready");
});
