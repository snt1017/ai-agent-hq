import { registry } from "@ai-hq/platform";
import { fixture } from "./fixture";
registry.register(fixture);
if (process.argv[2] === "api") {
  await import("../apps/api/src/index");
} else if (process.argv[2] === "worker") {
  await import("../apps/worker/src/index");
} else throw new Error("Expected api or worker");
