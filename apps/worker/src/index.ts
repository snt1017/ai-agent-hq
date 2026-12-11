import { startWorker } from "@ai-hq/platform";
const close = startWorker();
process.once("SIGTERM", () => void close());
process.once("SIGINT", () => void close());
