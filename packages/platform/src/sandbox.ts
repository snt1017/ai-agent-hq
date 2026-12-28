import { request } from "node:http";
import { Fault, type TaskFileInput, type PythonExecutor } from "@ai-hq/core";

export function pythonSource(answer: string) {
  const match = /^\s*```(?:python|py)\s*\n([\s\S]*?)\n```\s*$/i.exec(answer);
  const source = match?.[1] ?? answer.trim();
  if (!source || Buffer.byteLength(source) > 32768 || source.includes("```"))
    throw new Fault("invalid_sandbox_program");
  return source;
}

export function executePython(source: string, signal: AbortSignal) {
  return submit(process.env.HQ_SANDBOX_SOCKET, "/python", source, signal);
}

export function executeApproved(id: string, signal: AbortSignal) {
  return submit(process.env.HQ_APPROVED_SOCKET, "/approved", id, signal);
}

async function submit(
  socketPath: string | undefined,
  path: string,
  body: string,
  signal: AbortSignal,
): Promise<{
  exitCode: number;
  stdout: string;
  stderr: string;
  files?: TaskFileInput[];
}> {
  if (!socketPath) throw new Fault("sandbox_unavailable");
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Fault("sandbox_unavailable"));
    const call = request(
      { socketPath, path, method: "POST", signal },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("error", fail);
        res.on("data", (chunk) => {
          body += chunk;
          if (
            body.length > (path === "/python/files" ? 8 * 1024 * 1024 : 524288)
          )
            call.destroy(new Error("Response too large"));
        });
        res.on("end", () => {
          try {
            if (path === "/approved" && res.statusCode === 422)
              return reject(new Fault("unknown_approved_program"));
            if (res.statusCode !== 200) throw Error();
            const value = JSON.parse(body);
            if (
              !Number.isInteger(value.exitCode) ||
              typeof value.stdout !== "string" ||
              typeof value.stderr !== "string"
            )
              throw Error();
            resolve(value);
          } catch {
            fail();
          }
        });
      },
    );
    call.on("error", fail);
    call.end(body);
  });
}

export const wasiPython: PythonExecutor = {
  id: "python-wasi",
  capability: "python",
  fields: [],
  validate() {},
  execute(source, signal) {
    return submit(process.env.HQ_WASI_SOCKET, "/python", source, signal);
  },
};

export function executeWithWheels(
  source: string,
  wheels: string[],
  signal: AbortSignal,
) {
  return submit(
    process.env.HQ_WASI_SOCKET,
    "/python/wheels",
    JSON.stringify({ source, wheels }),
    signal,
  );
}

export function executeWithFiles(
  source: string,
  wheels: string[],
  inputs: TaskFileInput[],
  signal: AbortSignal,
) {
  return submit(
    process.env.HQ_WASI_SOCKET,
    "/python/files",
    JSON.stringify({ source, wheels, inputs }),
    signal,
  );
}
