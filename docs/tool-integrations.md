# Connect an agent to tools from the office

Sign in as director, open **Connections**, and find **Tool integrations**. Model connections choose the model that answers. Tool integrations grant an agent access to a specific data source or destination. Each model card shows its verification status and last verified model when available. Under **Tool integrations**, use the actions beside a tool to grant access or delete it. Under **Agent access**, each row identifies the agent and tool covered by that grant.

## Connect a custom API and schedule a report

1. Choose **Add integration → Custom HTTP API**. Name the integration and enter its HTTPS origin, for example `https://reports.example.com`.
2. Add a named GET endpoint such as `orders` at `/v1/orders?status=open`. Use **Add endpoint** for other resources from the same origin, such as `totals` at `/v1/totals`. A report reads all listed routes. Group routes that the same agent may read together.
3. For authenticated APIs, enter `Authorization` and the complete `Bearer …` value, or `X-API-Key` and the key. Leave both fields empty for a public API. Save the integration.
4. Choose **Grant access**, select an agent with a configured model, and describe its objective. For example, “Summarize open orders and flag late shipments.” Enter **60** to run hourly or **0** for on demand. A second agent needs its own grant.
5. Choose **Run now** and open the assigned agent's conversation. You can also ask the agent for an order report in natural language. The model selects from its granted report sources. Scheduled runs always use the specified grant.
6. Use **Revoke access** to stop subsequent reads and schedules for that grant. Delete an integration to remove its encrypted configuration and grants. Existing task history remains available to the director.

The API connector reads JSON from up to eight fixed routes. Each response can contain up to 64 KiB. Redirects are rejected. The director controls credentials, host, paths and query parameters. Choose a service credential with read access and expose only fields appropriate for the agent's configured model. The office sends report data to that model and persists its answer. Keep credentials out of names, objectives and chat. Use HTTPS or an SSH tunnel to reach a remote office.

## PostgreSQL and MongoDB

Use the same form and grant workflow. The worker needs network access to the data service. Inside Compose, `localhost` addresses the worker itself.

| Source     | Director supplies                                                                                                                                                                                            | Smoke test                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| PostgreSQL | Connection URI with a database and read-only user, schema, reporting view or table, and selected columns. TLS verifies the server by default. Use `?sslmode=disable` only for a trusted local test endpoint. | Put a known total in a reporting view, run the grant, and compare the answer with the view.       |
| MongoDB    | Connection URI, database, collection or view, and selected top-level fields. Single-host and DNS SRV URIs are supported.                                                                                     | Use a document with a known total and a private field. Grant only the total and check the report. |

The adapters read a sample of up to 50 rows or documents and exclude projected records over 8 KiB. The model receives up to 24,000 characters of serialized records. For complete period totals, aggregate in a database view or custom API before exposing the result. PostgreSQL queries use read-only sessions and quoted identifiers. MongoDB builds a fixed projection and aggregation pipeline.

## Triage Jira Service Management requests

1. If escalations should reach Slack, add **Slack channel**, enter a channel-specific incoming webhook, save it and grant that destination to the triage agent.
2. Add **Jira Service Management Cloud**. Enter the site origin, service desk and queue IDs, a service account email and API token, and the exact public question the agent may post.
3. Grant the Jira integration to the agent. Describe how to distinguish incomplete requests, team escalations and complete requests. Set the polling interval. Public replies and Slack delivery are independent permissions. The default records decisions in the office.
4. For a live smoke, use a dedicated test queue. Create a new request **after granting access**. Run the grant and inspect the conversation. When testing external delivery, explicitly enable the public question or select the previously granted Slack destination. Compare the external result with the task history and run again to check deduplication.

Each poll examines one page of up to five issues, advances its offset and wraps to the first page. Use a queue focused on new requests and choose an interval appropriate to the queue size. A ticket must still be visible when scanned. The model classifies summary and description. An authorized public reply uses the director's saved wording. A Slack escalation includes the issue key and a fixed review request. A receipt is recorded before transmission. If delivery times out or the worker is interrupted, subsequent polls skip resending and flag the uncertain delivery for inspection. Review the issue or channel manually.

[Atlassian queue API](https://developer.atlassian.com/cloud/jira/service-desk/rest/api-group-servicedesk/) · [Customer request comments](https://developer.atlassian.com/cloud/jira/service-desk/rest/api-group-request/) · [Slack incoming webhooks](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/)

## Scheduling, secrets and extensions

The worker checks for due grants every ten seconds. A busy agent retains its pending slot. After downtime a schedule runs once and starts its interval again. Concurrent schedulers use the same request ID per grant and due time. Grant access is checked at execution. Revocation applies to subsequent operations, including queued tasks. Requests already in flight may finish.

Configurations are encrypted in PostgreSQL with the installation's existing AES-GCM key. The settings API returns integration names, types and grants. The worker decrypts the configuration to call the service. The model receives the selected data, and code-execution containers receive no integration credentials. Integration results stay out of subsequent automatic colleague consultations.

A model provider and a tool integration are independent. Implement a capability from the [core integration ports](../packages/core/src/integrations.ts), put SDK dependencies in a connector package, and register it in the [platform integration catalog](../packages/platform/src/integrations.ts). Standard fields automatically get a configuration form. The [workflow checks](../tests/integration-workflows.ts) cover grants, routing, real database reads, simulated outbound requests and interrupted delivery. External MCP servers, arbitrary HTTP write operations and interactive OAuth flows require additional adapters.

For a code-execution grant, select **Python sandbox** and grant it to the intended programmer agent. Direct tasks and delegated calculations can use the same offline runner. [Python setup and delegation walkthrough](runtimes.md#grant-python-to-a-colleague-on-a-host-without-kvm).
