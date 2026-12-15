import { request } from "node:http";

export const image =
  "python@sha256:b47659d21a60135f52f162f9a9234784dcef99bdbaf6cd57c8486bfd0eddb29d";
export const programs = new Map([["multiply-6x7", "print(6 * 7)"]]);

function docker(socketPath, method, path, body, signal) {
  return new Promise((resolve, reject) => {
    const call = request(
      {
        socketPath,
        method,
        path: "/v1.44" + path,
        signal,
        headers: { "Content-Type": "application/json" },
      },
      (res) => {
        const chunks = [];
        let size = 0;
        res.on("error", reject);
        res.on("data", (chunk) => {
          size += chunk.length;
          if (size > 131072)
            call.destroy(new Error("Engine response exceeds limit"));
          else chunks.push(chunk);
        });
        res.on("end", () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            reject(
              Object.assign(
                new Error("Docker Engine returned " + res.statusCode),
                { status: res.statusCode },
              ),
            );
          } else resolve(Buffer.concat(chunks));
        });
      },
    );
    call.on("error", reject);
    call.end(body && JSON.stringify(body));
  });
}

function logs(buffer) {
  const stdout = [],
    stderr = [];
  for (let i = 0; i < buffer.length; ) {
    if (i + 8 > buffer.length) throw Error("Incomplete Docker log header");
    const length = buffer.readUInt32BE(i + 4);
    const stream = buffer[i];
    if ((stream !== 1 && stream !== 2) || i + 8 + length > buffer.length)
      throw Error("Invalid Docker log frame");
    (stream === 1 ? stdout : stderr).push(
      buffer.subarray(i + 8, i + 8 + length),
    );
    i += length + 8;
  }
  return {
    stdout: Buffer.concat(stdout).toString(),
    stderr: Buffer.concat(stderr).toString(),
  };
}

const ownerLabel = "org.ai-headquarters.approved-runner";

export function engine(socketPath, project) {
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(project))
    throw Error("Invalid Compose project name");
  const name = project + "-hq-approved-job";
  const container = "/containers/" + name;

  // The runner holds its volume lock across reconciliation and execution.
  async function cleanup() {
    const signal = AbortSignal.timeout(5000);
    let info;
    try {
      info = JSON.parse(
        await docker(socketPath, "GET", container + "/json", undefined, signal),
      );
    } catch (error) {
      if (error.status === 404) return;
      throw error;
    }
    if (
      info.Config.Labels?.[ownerLabel] !== project ||
      !/^[a-f0-9]{64}$/.test(info.Id)
    )
      throw Error("Container name belongs to another workload");
    await docker(
      socketPath,
      "DELETE",
      "/containers/" + info.Id + "?force=1&v=1",
      undefined,
      signal,
    );
  }

  async function run(id, signal) {
    if (!programs.has(id)) throw Error("Unknown approved program");
    signal.throwIfAborted();
    await cleanup();
    try {
      const created = JSON.parse(
        await docker(
          socketPath,
          "POST",
          "/containers/create?name=" + name,
          {
            Image: image,
            User: "65534:65534",
            Entrypoint: ["python", "-I", "-B", "-c"],
            Cmd: [programs.get(id)],
            Labels: { [ownerLabel]: project },
            NetworkDisabled: true,
            HostConfig: {
              Runtime: "runc",
              NetworkMode: "none",
              ReadonlyRootfs: true,
              CapDrop: ["ALL"],
              SecurityOpt: ["no-new-privileges=true"],
              Memory: 268435456,
              MemorySwap: 268435456,
              NanoCpus: 1000000000,
              PidsLimit: 64,
              LogConfig: {
                Type: "json-file",
                Config: { "max-size": "64k", "max-file": "1" },
              },
            },
          },
          signal,
        ),
      );
      if (!/^[a-f0-9]{64}$/.test(created.Id))
        throw Error("Invalid Docker container ID");
      const path = "/containers/" + created.Id;
      await docker(socketPath, "POST", path + "/start", undefined, signal);
      const waited = JSON.parse(
        await docker(
          socketPath,
          "POST",
          path + "/wait?condition=not-running",
          undefined,
          signal,
        ),
      );
      if (waited.Error || !Number.isInteger(waited.StatusCode))
        throw Error("Docker wait failed");
      const output = await docker(
        socketPath,
        "GET",
        path + "/logs?stdout=1&stderr=1",
        undefined,
        signal,
      );
      return { exitCode: waited.StatusCode, ...logs(output) };
    } finally {
      await cleanup();
    }
  }
  return { run };
}
