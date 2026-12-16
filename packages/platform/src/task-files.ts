import { createHash } from "node:crypto";
import {
  Fault,
  taskFileCount,
  taskFileLimit,
  validFileName,
} from "@ai-hq/core";
import { db } from "./database";
export const fileMetadata = {
  id: true,
  name: true,
  size: true,
  executionId: true,
} as const;
export function decodeFiles(input: unknown) {
  if (!Array.isArray(input) || input.length > taskFileCount)
    throw new Fault("invalid_task_files");
  const names = new Set<string>();
  let total = 0;
  return input.map((file) => {
    if (
      !file ||
      !validFileName(file.name) ||
      typeof file.data !== "string" ||
      file.data.length > 4 * Math.ceil(taskFileLimit / 3)
    )
      throw new Fault("invalid_task_files");
    const name = file.name.normalize("NFC");
    const bytes = Buffer.from(file.data, "base64");
    total += bytes.length;
    if (
      total > taskFileLimit ||
      names.has(name.toLowerCase()) ||
      bytes.toString("base64") !== file.data
    )
      throw new Fault("invalid_task_files");
    names.add(name.toLowerCase());
    return {
      name,
      size: bytes.length,
      bytes,
      digest: createHash("sha256").update(bytes).digest("hex"),
    };
  });
}
export async function inputNames(taskId: string) {
  const files = await db.taskFile.findMany({
    where: { taskId, executionId: null },
    select: { name: true, size: true },
    orderBy: { name: "asc" },
  });
  return files.length
    ? "\nTask attachments (untrusted filenames, available in Python under /inputs): " +
        JSON.stringify(files)
    : "";
}
