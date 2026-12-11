# Amazon Bedrock provider

The [Bedrock Converse API](https://docs.aws.amazon.com/bedrock/latest/userguide/conversation-inference.html) adapter uses the AWS SDK for JavaScript v3. Configure the source region and assign an exact model ID or inference profile ID to the agent. Choose a model supporting ConverseStream. The identity needs `bedrock:InvokeModelWithResponseStream` for that model and any destinations used by the profile.

Leave the credential fields empty to use the worker's AWS credential chain, or provide per-connection access key ID, secret access key and optional session token. AWS signs the request. Credentials are encrypted at rest. Review regional routing when authorizing an inference profile.

## Live smoke test

With a valid local AWS session and the exported variables below:

```sh
docker compose run --rm --no-deps -e HQ_REGION -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY -e AWS_SESSION_TOKEN worker pnpm exec tsx scripts/provider-smoke.ts bedrock "$MODEL_OR_PROFILE_ID"
```

Expect a nonempty response and reported token counts. Omit individual credentials when the worker has a workload role. The adapter caps output at 1,024 tokens per request. The [SDK contract](contract.ts) supplies a synthetic SDK event stream and requires no AWS account.
