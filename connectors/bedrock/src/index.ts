import {
  BedrockRuntimeClient,
  ConverseStreamCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { Fault, translateFailure, type Provider } from "@ai-hq/core";
export const bedrock: Provider = {
  id: "bedrock",
  name: "Amazon Bedrock",
  fields: [
    {
      key: "region",
      label: "AWS region",
      type: "text",
      required: true,
      hint: "Use the region of your model or inference profile.",
    },
    { key: "accessKeyId", label: "Access key ID", type: "text" },
    { key: "secretAccessKey", label: "Secret access key", type: "password" },
    { key: "sessionToken", label: "Session token", type: "password" },
  ],
  capabilities: { streaming: true, usage: true, cancellation: true },
  validate(c) {
    if (
      !/^[a-z]{2}(?:-[a-z0-9]+)+-\d+$/.test(c.region) ||
      !!c.accessKeyId !== !!c.secretAccessKey ||
      (c.sessionToken && !c.accessKeyId)
    )
      throw new Fault("invalid_configuration");
  },
  async *generate({ config, model, instructions, messages, signal }) {
    const client = new BedrockRuntimeClient({
      region: config.region,
      maxAttempts: 1,
      credentials: config.accessKeyId
        ? {
            accessKeyId: config.accessKeyId,
            secretAccessKey: config.secretAccessKey,
            sessionToken: config.sessionToken,
          }
        : undefined,
    });
    try {
      signal.throwIfAborted();
      const output = await client.send(
        new ConverseStreamCommand({
          modelId: model,
          system: instructions ? [{ text: instructions }] : undefined,
          messages: messages.map((m) => ({
            role: m.role,
            content: [{ text: m.content }],
          })),
          inferenceConfig: { maxTokens: 1024 },
        }),
        { abortSignal: signal },
      );
      let finished = false;
      for await (const part of output.stream ?? []) {
        if (part.contentBlockDelta?.delta?.text)
          yield { text: part.contentBlockDelta.delta.text };
        if (part.messageStop) finished = true;
        if (part.metadata?.usage)
          yield {
            inputTokens: part.metadata.usage.inputTokens,
            outputTokens: part.metadata.usage.outputTokens,
          };
        if (Object.keys(part).some((k) => k.endsWith("Exception")))
          throw new Fault("provider_failed", 502);
      }
      if (!finished) throw new Fault("incomplete_response", 502);
    } catch (error) {
      throw translateFailure(error);
    } finally {
      client.destroy();
    }
  },
};
