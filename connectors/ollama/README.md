# Ollama provider

Calls the [native chat API](https://docs.ollama.com/api/chat). Incremental JSON records carry text; the terminal record carries the prompt and output evaluation counts. A truncated stream fails the task.

Open Connections, choose Ollama and enter the server origin. The default allowlist contains `http://ollama:11434`. To authorize another server, set the API environment variable `OLLAMA_ALLOWED_ORIGINS` to a comma-separated list of exact origins and recreate the API. Configure only servers controlled by your workspace. Use the tag returned by `ollama list`.

## Live smoke test

After starting Ollama and pulling the model as described in the [quick start](../../README.md#first-conversation-with-ollama):

```sh
docker compose run --rm --no-deps -e HQ_ENDPOINT=http://ollama:11434 worker pnpm exec tsx scripts/provider-smoke.ts ollama smollm2:135m
```

Expect a JSON line containing provider, model, nonempty response and reported usage. This directly exercises the adapter. A successful message through the workspace additionally verifies the saved connection. The [contract](contract.ts) runs without a model download.
