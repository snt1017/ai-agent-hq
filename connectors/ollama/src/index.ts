import { Fault, translateFailure, type Provider } from "@ai-hq/core";
export const ollama: Provider = {
  id: "ollama",
  name: "Ollama",
  fields: [
    {
      key: "endpoint",
      label: "Server URL",
      type: "url",
      required: true,
      hint: "http://ollama:11434",
    },
  ],
  capabilities: { streaming: true, usage: true, cancellation: true },
  validate({ endpoint }) {
    let url: URL;
    try {
      url = new URL(endpoint);
    } catch {
      throw new Fault("invalid_endpoint");
    }
    const allowed = (
      process.env.OLLAMA_ALLOWED_ORIGINS ?? "http://ollama:11434"
    )
      .split(",")
      .map((x) => x.trim());
    if (
      !allowed.includes(url.origin) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      throw new Fault("invalid_endpoint");
  },
  async listModels(config, signal) {
    try {
      const response = await fetch(new URL("/api/tags", config.endpoint), {
        signal,
        redirect: "error",
      });
      if (!response.ok) throw { status: response.status };
      const data = (await response.json()) as { models: { name: string }[] };
      return data.models
        .map((m) => m.name)
        .filter((name) => typeof name === "string")
        .sort();
    } catch (error) {
      throw translateFailure(error);
    }
  },
  async *generate({ config, model, instructions, messages, signal }) {
    try {
      signal.throwIfAborted();
      const response = await fetch(new URL("/api/chat", config.endpoint), {
        method: "POST",
        redirect: "error",
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          stream: true,
          messages: [{ role: "system", content: instructions }, ...messages],
        }),
      });
      if (!response.ok || !response.body) throw { status: response.status };
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      let pending = "";
      let finished = false;
      try {
        while (!finished) {
          const { done, value } = await reader.read();
          pending += value ?? "";
          const lines = pending.split("\n");
          pending = done ? "" : lines.pop()!;
          for (const line of lines) {
            if (!line.trim()) continue;
            const part = JSON.parse(line);
            if (part.error) throw new Fault("provider_failed", 502);
            if (part.message?.content) yield { text: part.message.content };
            if (part.done) {
              finished = true;
              yield {
                inputTokens: part.prompt_eval_count,
                outputTokens: part.eval_count,
              };
              break;
            }
          }
          if (done && !finished) throw new Fault("incomplete_response", 502);
        }
      } finally {
        await reader.cancel();
      }
    } catch (error) {
      throw translateFailure(error);
    }
  },
};
