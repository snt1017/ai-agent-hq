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
      const roster = JSON.parse(directory) as {
        id: string;
        role: string;
        name: string;
        tools: string[];
      }[];
      const prompt = messages.at(-1)!.content;
      if (
        prompt === "Ask Sage to execute Python for the 47th prime" ||
        prompt === "Ask Sage to use the six library"
      ) {
        const sage = roster.find(
          (p) => p.name === "Sage" && p.tools.includes("Python"),
        );
        yield {
          text: sage
            ? JSON.stringify({
                peerId: sage.id,
                question:
                  prompt === "Ask Sage to use the six library"
                    ? "Use the six library"
                    : "Execute Python for the 47th prime",
              })
            : "PASS",
        };
        return;
      }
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
      instructions.includes("<run_python>") &&
      messages.at(-1)?.content === "Use the six library"
    ) {
      yield {
        text: instructions.includes("sales.csv")
          ? `<run_python>
# hq-requires: six==1.17.0
import six, csv
from hq_reports import bar_chart, write_xlsx
with open('/inputs/sales.csv') as f: rows = list(csv.DictReader(f))
labels = [r['region'] for r in rows]
values = [int(r['sales']) for r in rows]
write_xlsx('/outputs/summary.xlsx', [['Region','Sales'], *zip(labels,values)])
bar_chart('/outputs/chart.svg', labels, values, 'Sales')
print(six.__version__)
</run_python>`
          : "<run_python>\n# hq-requires: six==1.17.0\nimport six\nprint(six.__version__)\n</run_python>",
      };
      return;
    }
    if (
      instructions.includes("<run_python>") &&
      messages.at(-1)?.content === "Execute Python for the 47th prime"
    ) {
      yield {
        text: "<run_python>\nfrom math import isqrt\nprimes = []\nn = 2\nwhile len(primes) < 47:\n    if all(n % d for d in range(2, isqrt(n) + 1)):\n        primes.append(n)\n    n += 1\nprint(primes[-1])\n</run_python>",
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
