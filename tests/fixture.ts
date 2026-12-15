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
  async *generate({ instructions, messages, config, signal }) {
    signal.throwIfAborted();
    const directory = instructions.split("\nColleague directory: ")[1];
    if (directory) {
      const roster = JSON.parse(directory) as { id: string; role: string }[];
      const prompt = messages.at(-1)!.content;
      const specialist = roster.find(
        (p) => p.role === "Accessibility reviewer",
      );
      yield {
        text:
          prompt === "Review the accessibility of this form" && specialist
            ? JSON.stringify({
                peerId: specialist.id,
                question: "Which accessibility checks apply to this form?",
              })
            : "PASS",
      };
      return;
    }
    if (
      instructions.includes("Output exactly PASS") &&
      messages.at(-1)?.content === "Answer independently"
    ) {
      yield { text: "PASS" };
      return;
    }
    if (
      messages.length === 1 &&
      messages[0].content === "Received Check the release format"
    ) {
      yield {
        text: instructions.includes("Start with the release checklist.")
          ? "Start with the release checklist."
          : "Missing peer preference",
      };
      return;
    }
    if (messages.at(-1)?.content === "recover queued work") {
      if (
        !instructions.includes("Me gusta que uses listas cortas.") ||
        messages.some((m) => m.content.includes("listas cortas"))
      )
        throw new Error(
          "Long-term preference did not survive independently of history",
        );
    }
    if (
      messages.at(-1)?.content === "/run Print forty-two" &&
      instructions.includes("standalone Python")
    ) {
      yield { text: "print(42)" };
      return;
    }
    yield { text: config.prefix + " " };
    yield { text: messages.at(-1)!.content };
    yield { inputTokens: 2, outputTokens: 3 };
  },
};
