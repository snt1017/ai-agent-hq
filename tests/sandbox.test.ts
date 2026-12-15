import { once } from "node:events";
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { executePython, pythonSource } from "../packages/platform/src/sandbox";

test("only a bounded single program is submitted to the worker socket", async () => {
  const source = pythonSource("\n```python\nprint(42)\n```");
  assert.equal(source, "print(42)");
  assert.throws(
    () => pythonSource("x".repeat(32769)),
    /invalid_sandbox_program/,
  );
  assert.throws(
    () => pythonSource("Explanation\n```python\npass\n```"),
    /invalid_sandbox_program/,
  );
  const directory = await mkdtemp(join(tmpdir(), "hq-code-"));
  const socket = join(directory, "runner.sock");
  const previous = process.env.HQ_SANDBOX_SOCKET;
  const server = createServer(async (req, res) => {
    let data = "";
    for await (const part of req) data += part;
    assert.equal(data, source);
    assert.equal(req.url, "/python");
    res.end(JSON.stringify({ stdout: "42\n", stderr: "", exitCode: 0 }));
  });
  try {
    await new Promise<void>((resolve) => server.listen(socket, resolve));
    process.env.HQ_SANDBOX_SOCKET = socket;
    assert.equal(
      (await executePython(source, AbortSignal.timeout(5000))).stdout,
      "42\n",
    );
    delete process.env.HQ_SANDBOX_SOCKET;
    await assert.rejects(
      executePython(source, AbortSignal.timeout(5000)),
      /sandbox_unavailable/,
    );
  } finally {
    if (previous !== undefined) process.env.HQ_SANDBOX_SOCKET = previous;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(directory, { recursive: true, force: true });
  }
});

test("runner provisions, isolates and removes a sandbox per request", async () => {
  const { mkdir, symlink, copyFile, readFile, access } = await import(
    "node:fs/promises"
  );
  const { spawn } = await import("node:child_process");
  const dir = await mkdtemp(join(tmpdir(), "hq-lifecycle-"));
  await mkdir(join(dir, "scripts"));
  await mkdir(join(dir, "apps/sandbox-runner"), { recursive: true });
  await copyFile(
    "apps/sandbox-runner/server.mjs",
    join(dir, "apps/sandbox-runner/server.mjs"),
  );
  await symlink("/bin/true", join(dir, "scripts/sandbox-check"));
  await symlink(join(process.cwd(), "tests/fixtures/sbx"), join(dir, "sbx"));
  const child = spawn(process.execPath, ["apps/sandbox-runner/server.mjs"], {
    cwd: dir,
    env: {
      ...process.env,
      HOME: dir,
      HQ_RUNNER_DIR: dir,
      HQ_PYTHON_IMAGE: "python@sha256:" + "a".repeat(64),
      PATH: dir + ":" + process.env.PATH,
    },
  });
  const done = once(child, "exit");
  const previous = process.env.HQ_SANDBOX_SOCKET;
  try {
    await Promise.race([
      once(child.stdout, "data", { signal: AbortSignal.timeout(5000) }),
      done.then(() => {
        throw Error("Runner failed to start");
      }),
    ]);
    process.env.HQ_SANDBOX_SOCKET = join(dir, "runner.sock");
    const result = await executePython(
      "raise SystemExit(2)",
      AbortSignal.timeout(5000),
    );
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "result\n");
    assert.equal(
      await readFile(join(dir, "program"), "utf8"),
      "raise SystemExit(2)",
    );
    const [create, exec, remove] = (await readFile(join(dir, "calls"), "utf8"))
      .trim()
      .split("\n");
    const name = create.match(/^create shell --name (hq-job-[a-f0-9-]+) /)?.[1];
    assert.ok(name);
    assert.ok(
      exec.startsWith(
        "exec -i " + name + " docker run --rm -i --network none --read-only",
      ),
    );
    assert.equal(remove, "rm --force " + name);
    await assert.rejects(access(join(dir, ".ai-hq-sandbox-job")));
  } finally {
    child.kill();
    await done;
    if (previous === undefined) delete process.env.HQ_SANDBOX_SOCKET;
    else process.env.HQ_SANDBOX_SOCKET = previous;
    await rm(dir, { recursive: true, force: true });
  }
});
