import { type Provider, Fault } from "@ai-hq/core";
export const fixture: Provider = {
  id: "contract-example",
  name: "Contract example",
  fields: [
    { key: "prefix", type: "text", label: "Response prefix", required: true },
  ],
  capabilities: { streaming: true, usage: true },
  validate(c) {
    if (!c.prefix) throw new Fault("invalid_configuration");
  },
  async *generate({ messages, config, signal }) {
    signal.throwIfAborted();
    yield { text: config.prefix + " " };
    yield { text: messages.at(-1)!.content };
    yield { inputTokens: 2, outputTokens: 3 };
  },
};
