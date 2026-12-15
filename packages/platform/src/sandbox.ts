import { request } from "node:http";
import { Fault } from "@ai-hq/core";

export function pythonSource(answer: string) {
  const match = /^\s*```(?:python|py)\s*\n([\s\S]*?)\n```\s*$/i.exec(answer);
  const source = match?.[1] ?? answer.trim();
  if (!source || Buffer.byteLength(source) > 32768 || source.includes("```"))
    throw new Fault("invalid_sandbox_program");
  return source;
}

export async function executePython(
  source: string,
  signal: AbortSignal,
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const socketPath = process.env.HQ_SANDBOX_SOCKET;
  if (!socketPath) throw new Fault("sandbox_unavailable");
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Fault("sandbox_unavailable"));
    const call = request(
      { socketPath, path: "/python", method: "POST", signal },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("error", fail);
        res.on("data", (chunk) => {
          body += chunk;
          if (body.length > 524288)
            call.destroy(new Error("Response too large"));
        });
        res.on("end", () => {
          try {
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
    call.end(source);
  });
}
