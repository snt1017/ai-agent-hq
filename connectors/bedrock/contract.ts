import { mock } from "node:test";
import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { bedrock } from "./src";
import { providerContract } from "../../tests/provider-contract";
providerContract(bedrock, { region: "us-east-1" }, (fail) => {
  const stub = mock.method(BedrockRuntimeClient.prototype, "send", async () => {
    if (fail) throw { $metadata: { httpStatusCode: 401 } };
    return {
      stream: (async function* () {
        yield { contentBlockDelta: { delta: { text: "hello" } } };
        yield { messageStop: { stopReason: "end_turn" } };
        yield { metadata: { usage: { outputTokens: 2 } } };
      })(),
    };
  });
  return () => stub.mock.restore();
});
