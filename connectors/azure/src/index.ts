import OpenAI from "openai";
import {
  DefaultAzureCredential,
  getBearerTokenProvider,
} from "@azure/identity";
import { Fault, translateFailure, type Provider } from "@ai-hq/core";
export const azure: Provider = {
  id: "azure",
  name: "Azure OpenAI",
  fields: [
    {
      key: "endpoint",
      label: "Azure resource URL",
      type: "url",
      required: true,
      hint: "https://your-resource.openai.azure.com",
    },
    {
      key: "apiKey",
      label: "API key",
      type: "password",
      hint: "Leave empty to use the worker's Microsoft Entra identity.",
    },
  ],
  capabilities: { streaming: true, usage: true, cancellation: true },
  validate({ endpoint }) {
    if (
      !/^https:\/\/[a-z0-9-]+\.(openai\.azure\.com|services\.ai\.azure\.com)\/?$/i.test(
        endpoint,
      )
    )
      throw new Fault("invalid_endpoint");
  },
  async *generate({ config, model, instructions, messages, signal }) {
    try {
      signal.throwIfAborted();
      const apiKey =
        config.apiKey ||
        getBearerTokenProvider(
          new DefaultAzureCredential(),
          "https://ai.azure.com/.default",
        );
      const client = new OpenAI({
        apiKey,
        baseURL: new URL("/openai/v1/", config.endpoint).href,
        maxRetries: 0,
      });
      const stream = await client.responses.create(
        { model, instructions, input: messages, stream: true, store: false },
        { signal },
      );
      let finished = false;
      for await (const part of stream) {
        if (part.type === "response.output_text.delta")
          yield { text: part.delta };
        if (part.type === "response.completed") {
          finished = true;
          yield {
            inputTokens: part.response.usage?.input_tokens,
            outputTokens: part.response.usage?.output_tokens,
          };
        }
      }
      if (!finished) throw new Fault("incomplete_response", 502);
    } catch (error) {
      throw translateFailure(error);
    }
  },
};
