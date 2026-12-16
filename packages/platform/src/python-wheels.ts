import { unzipSync, zipSync } from "fflate";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Fault } from "@ai-hq/core";

export type Wheel = {
  pin: string;
  filename: string;
  sha256: string;
  url: string;
  advisories: string[];
};
const catalog: Wheel[] = [
  {
    pin: "six==1.17.0",
    filename: "six-1.17.0-py2.py3-none-any.whl",
    sha256: "4721f391ed90541fddacab5acf947aa0d3dc7d27b2e1e8eda2be8970586c3274",
    url: "",
    advisories: [],
  },
];
const wheelLimit = 1024 * 1024;

async function download(url: string, signal: AbortSignal, limit: number) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      redirect: "error",
    });
    if (!response.ok || !response.body) throw Error();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > limit) throw Error();
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } catch {
    throw new Fault("python_library_unavailable");
  }
}
function wheelUrl(url: string) {
  return /^https:\/\/files\.pythonhosted\.org\/packages\/[a-zA-Z0-9._/-]+\.whl$/.test(
    url,
  );
}
export function trustedWheel(wheel: Wheel) {
  return catalog.some(
    (entry) =>
      entry.pin === wheel.pin &&
      entry.filename === wheel.filename &&
      entry.sha256 === wheel.sha256 &&
      wheel.url === "",
  );
}
export async function resolveWheel(
  pin: string,
  signal: AbortSignal,
): Promise<Wheel> {
  const bundled = catalog.find((entry) => entry.pin === pin);
  if (bundled) return { ...bundled };
  const [name, version] = pin.split("==");
  const data = JSON.parse(
    (
      await download(
        `https://pypi.org/pypi/${name}/${version}/json`,
        signal,
        wheelLimit,
      )
    ).toString(),
  );
  const file = data.urls?.find(
    (f: {
      filename: string;
      size: number;
      packagetype: string;
      yanked: boolean;
      url: string;
      digests: { sha256: string };
    }) =>
      f.packagetype === "bdist_wheel" &&
      !f.yanked &&
      /-(?:py2\.)?py3-none-any\.whl$/.test(f.filename) &&
      f.size <= wheelLimit &&
      wheelUrl(f.url) &&
      /^[a-f0-9]{64}$/.test(f.digests.sha256),
  );
  if (
    !file ||
    data.info?.version !== version ||
    data.info.name.toLowerCase().replace(/[-_.]+/g, "-") !== name ||
    data.info.requires_dist?.some((r: string) => !/;\s*extra\s*==/.test(r))
  )
    throw new Fault("python_library_unsupported");
  return {
    pin,
    filename: file.filename,
    sha256: file.digests.sha256,
    url: file.url,
    advisories: (data.vulnerabilities ?? [])
      .flatMap((v: { id?: string; withdrawn?: string }) =>
        !v.withdrawn && typeof v.id === "string" ? [v.id.slice(0, 100)] : [],
      )
      .slice(0, 50),
  };
}
export async function wheelBytes(w: Wheel, signal: AbortSignal) {
  let bytes: Buffer;
  if (trustedWheel(w))
    bytes = await readFile(new URL("../wheels/" + w.filename, import.meta.url));
  else {
    if (!wheelUrl(w.url)) throw new Fault("python_library_unsupported");
    bytes = await download(w.url, signal, wheelLimit);
  }
  if (createHash("sha256").update(bytes).digest("hex") !== w.sha256)
    throw new Fault("python_library_integrity");
  // The WASI interpreter has zipimport but no zlib. Preserve file contents and use stored ZIP entries.
  try {
    let total = 0;
    let count = 0;
    const files = unzipSync(bytes, {
      filter(file) {
        total += Math.max(file.originalSize, file.size);
        if (
          ++count > 512 ||
          total > wheelLimit ||
          file.name.length > 240 ||
          file.name.startsWith("/") ||
          file.name.includes("\\") ||
          file.name.split("/").includes("..")
        )
          throw Error();
        return !file.name.endsWith("/");
      },
    });
    const meta = Object.keys(files).find((path) =>
      path.endsWith(".dist-info/WHEEL"),
    );
    if (
      !meta ||
      !/^Root-Is-Purelib: true\s*$/im.test(Buffer.from(files[meta]).toString())
    )
      throw Error();
    const stored = zipSync(files, { level: 0 });
    if (stored.length > wheelLimit) throw Error();
    return Buffer.from(stored).toString("base64");
  } catch {
    throw new Fault("python_library_unsupported");
  }
}
