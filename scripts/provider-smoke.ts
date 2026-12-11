import { createRegistry } from "@ai-hq/platform";
import { validateConfig } from "@ai-hq/core";
const [id, model] = process.argv.slice(2);
if (!id || !model) throw new Error("Usage: provider-smoke.ts PROVIDER MODEL");
const adapter = createRegistry().get(id);
const input = Object.fromEntries(
  adapter.fields.map((f) => [
    f.key,
    process.env[
      "HQ_" + f.key.replace(/([a-z])([A-Z])/g, "$1_$2").toUpperCase()
    ],
  ]),
);
const config = validateConfig(adapter, input);
let text = "";
const usage: Record<string, number | undefined> = {};
for await (const chunk of adapter.generate({
  model,
  config,
  instructions: "Answer concisely.",
  messages: [{ role: "user", content: "Name one color." }],
  signal: AbortSignal.timeout(120000),
})) {
  if ("text" in chunk) text += chunk.text;
  else Object.assign(usage, chunk);
}
if (!text.trim()) throw new Error("Missing provider response");
console.log(
  JSON.stringify({ provider: id, model, response: text.slice(0, 160), usage }),
);
