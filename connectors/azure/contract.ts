import { mock } from "node:test";
import { azure } from "./src";
import { providerContract } from "../../tests/provider-contract";
providerContract(
  azure,
  { endpoint: "https://example.openai.azure.com", apiKey: "test-only" },
  (fail) => {
    const stub = mock.method(globalThis, "fetch", async () =>
      fail
        ? new Response("{}", { status: 401 })
        : new Response(
            'data: {"type":"response.output_text.delta","delta":"hello"}\n\ndata: {"type":"response.completed","response":{"usage":{"output_tokens":2}}}\n\n',
            { headers: { "content-type": "text/event-stream" } },
          ),
    );
    return () => stub.mock.restore();
  },
);
