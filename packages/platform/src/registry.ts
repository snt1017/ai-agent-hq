import { Registry, type Provider } from "@ai-hq/core";
import { ollama } from "@ai-hq/ollama";
import { azure } from "@ai-hq/azure";
import { bedrock } from "@ai-hq/bedrock";
export function createRegistry(extra: Provider[] = []) {
  return new Registry([ollama, azure, bedrock, ...extra]);
}
export const registry = createRegistry();
