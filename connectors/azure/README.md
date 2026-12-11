# Azure OpenAI provider

Use an Azure OpenAI resource endpoint and an exact deployment name. The adapter uses the [Azure Responses API](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/responses) through the OpenAI TypeScript SDK. It requests streaming with provider-side storage disabled. The connection supports an encrypted API key or the worker's Microsoft Entra identity through DefaultAzureCredential. Grant inference access and supply workload identity settings only to the worker.

## Live smoke test

Supply `HQ_ENDPOINT`, `HQ_API_KEY` and `DEPLOYMENT` in your local shell. The command forwards the environment values without writing a secret into the repository.

```sh
docker compose run --rm --no-deps -e HQ_ENDPOINT -e HQ_API_KEY worker pnpm exec tsx scripts/provider-smoke.ts azure "$DEPLOYMENT"
```

Expect a nonempty response and any reported usage. To verify Entra, omit the key and configure the worker's Azure identity. A 401/403 returns `provider_unauthorized`. The [SDK contract](contract.ts) uses synthetic transport responses. A live run requires a supported deployment and incurs provider usage.
