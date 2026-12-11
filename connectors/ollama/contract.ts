import { mock } from "node:test";
import { ollama } from "./src";
import { providerContract } from "../../tests/provider-contract";
providerContract(ollama, { endpoint: "http://ollama:11434" }, (fail) => {
  const stub = mock.method(globalThis, "fetch", async () =>
    fail
      ? new Response("", { status: 401 })
      : new Response(
          '{"message":{"content":"hello"}}\n{"done":true,"eval_count":2}\n',
        ),
  );
  return () => stub.mock.restore();
});
