import assert from "node:assert/strict";
import test from "node:test";
import {
  Fault,
  validateConfig,
  type Provider,
  type Generation,
  type Config,
} from "@ai-hq/core";
export function providerContract(
  p: Provider,
  config: Config,
  intercept: (fail: boolean) => () => void,
) {
  test(
    p.name + " schema, generation, usage and error normalization",
    async () => {
      assert.deepEqual(validateConfig(p, config), config);
      assert.throws(() => validateConfig(p, {}));
      const input: Generation = {
        config,
        model: "contract-model",
        instructions: "Respond",
        messages: [{ role: "user", content: "test" }],
        signal: new AbortController().signal,
      };
      if (p.capabilities.cancellation) {
        await assert.rejects(
          Array.fromAsync(
            p.generate({ ...input, signal: AbortSignal.abort() }),
          ),
          (e: unknown) => e instanceof Fault && e.code === "run_interrupted",
        );
      }
      let restore = intercept(false);
      try {
        const chunks = await Array.fromAsync(p.generate(input));
        assert.equal(
          chunks
            .filter((c) => "text" in c)
            .map((c) => c.text)
            .join(""),
          "hello",
        );
        if (p.capabilities.usage)
          assert.ok(
            chunks.some((c) => "outputTokens" in c && c.outputTokens === 2),
          );
      } finally {
        restore();
      }
      restore = intercept(true);
      try {
        await assert.rejects(
          Array.fromAsync(p.generate(input)),
          (e: unknown) =>
            e instanceof Fault && e.code === "provider_unauthorized",
        );
      } finally {
        restore();
      }
    },
  );
}
