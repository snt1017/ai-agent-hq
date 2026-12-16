import { chmod, mkdir, opendir, open, writeFile } from "node:fs/promises";
import { constants } from "node:fs";

const limit = 5 * 1024 * 1024;
function valid(name) {
  return (
    typeof name === "string" &&
    name === name.trim() &&
    name.length > 0 &&
    name.length <= 120 &&
    !name.startsWith(".") &&
    !/[\\/:*?"<>|\p{Cc}\p{Cf}]/u.test(name)
  );
}
export async function prepareFiles(dir, inputs) {
  if (!Array.isArray(inputs) || inputs.length > 6)
    throw Error("Invalid inputs");
  await mkdir(dir + "/inputs");
  await mkdir(dir + "/outputs");
  let size = 0;
  for (const file of inputs) {
    if (!valid(file.name) || typeof file.data !== "string")
      throw Error("Invalid input");
    const bytes = Buffer.from(file.data, "base64");
    size += bytes.length;
    if (size > limit) throw Error("Input limit exceeded");
    await writeFile(dir + "/inputs/" + file.name, bytes, {
      mode: 0o400,
      flag: "wx",
    });
  }
  await chmod(dir + "/inputs", 0o500);
}
export async function collectFiles(dir) {
  const files = [];
  let size = 0;
  for await (const entry of await opendir(dir + "/outputs")) {
    if (!entry.isFile() || !valid(entry.name) || files.length >= 6)
      throw Error("Only six named regular output files are supported.");
    const f = await open(
      dir + "/outputs/" + entry.name,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      const info = await f.stat();
      size += info.size;
      if (!info.isFile() || info.nlink !== 1 || size > limit)
        throw Error("Output files exceed the allowed type or size.");
      files.push({
        name: entry.name,
        data: (await f.readFile()).toString("base64"),
      });
    } finally {
      await f.close();
    }
  }
  return files;
}
