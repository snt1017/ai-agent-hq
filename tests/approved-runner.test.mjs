import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { engine, image } from "../apps/approved-runner/engine.mjs";

test("approved jobs use the operator's image, programs and resource limits", async () => {
  const dir = await mkdtemp(join(tmpdir(), "hq-engine-"));
  const socket = join(dir, "docker.sock");
  const calls = [];
  const id = "a".repeat(64);
  let owned = false;
  let failStart = false;
  let collision = false;
  const server = createServer(async (req, res) => {
    const path = req.url.replace(/^\/v1.44/, "");
    calls.push([req.method, path]);
    if (path.endsWith("/json")) {
      if (!owned && !collision) return res.writeHead(404).end();
      return res.end(
        JSON.stringify({
          Id: id,
          Config: {
            Labels: collision
              ? {}
              : { "org.ai-headquarters.approved-runner": "test" },
          },
        }),
      );
    }
    if (path === "/containers/create?name=test-hq-approved-job") {
      let body = "";
      for await (const part of req) body += part;
      const config = JSON.parse(body);
      assert.equal(config.Image, image);
      assert.equal(config.User, "65534:65534");
      assert.deepEqual(config.Entrypoint, ["python", "-I", "-B", "-c"]);
      assert.deepEqual(config.Cmd, ["print(6 * 7)"]);
      assert.equal(config.NetworkDisabled, true);
      assert.equal(config.HostConfig.Runtime, "runc");
      assert.equal(config.HostConfig.NetworkMode, "none");
      assert.equal(config.HostConfig.ReadonlyRootfs, true);
      assert.deepEqual(config.HostConfig.CapDrop, ["ALL"]);
      assert.deepEqual(config.HostConfig.SecurityOpt, [
        "no-new-privileges=true",
      ]);
      assert.equal(config.HostConfig.Memory, 268435456);
      assert.equal(config.HostConfig.NanoCpus, 1000000000);
      assert.equal(config.HostConfig.PidsLimit, 64);
      assert.equal(config.HostConfig.Binds, undefined);
      assert.equal(config.HostConfig.Privileged, undefined);
      owned = true;
      return res.writeHead(201).end(JSON.stringify({ Id: id }));
    }
    if (path.endsWith("/start"))
      return res.writeHead(failStart ? 500 : 204).end();
    if (path.includes("/wait?")) return res.end('{"StatusCode":0}');
    if (path.includes("/logs?"))
      return res.end(Buffer.from([1, 0, 0, 0, 0, 0, 0, 3, 52, 50, 10]));
    assert.deepEqual(
      [req.method, path],
      ["DELETE", "/containers/" + id + "?force=1&v=1"],
    );
    owned = false;
    res.writeHead(204).end();
  });
  try {
    await new Promise((resolve) => server.listen(socket, resolve));
    const runner = engine(socket, "test");
    const signal = AbortSignal.timeout(10000);
    await assert.rejects(
      runner.run("print(42)", signal),
      /Unknown approved program/,
    );
    assert.equal(calls.length, 0);
    assert.deepEqual(await runner.run("multiply-6x7", signal), {
      exitCode: 0,
      stdout: "42\n",
      stderr: "",
    });
    assert.equal(owned, false);
    failStart = true;
    await assert.rejects(
      runner.run("multiply-6x7", signal),
      /Docker Engine returned 500/,
    );
    assert.equal(owned, false);
    collision = true;
    await assert.rejects(
      runner.run("multiply-6x7", signal),
      /another workload/,
    );
    assert.ok(calls.at(-1)[1].endsWith("/json"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  }
});
