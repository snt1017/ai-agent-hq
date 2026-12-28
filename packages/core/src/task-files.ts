export const taskFileLimit = 5 * 1024 * 1024;
export const taskFileCount = 6;
export type TaskFileInput = { name: string; data: string };
export function validFileName(name: unknown): name is string {
  return (
    typeof name === "string" &&
    name.length > 0 &&
    name.length <= 120 &&
    name === name.trim() &&
    !name.startsWith(".") &&
    !/[\\/:*?"<>|\p{Cc}\p{Cf}]/u.test(name)
  );
}
