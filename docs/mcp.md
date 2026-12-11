# MCP access

Configure a Streamable HTTP client with the URL `http://127.0.0.1:4311/mcp` and an Authorization header containing `Bearer <token>`. Read the token from the local private environment file. The endpoint rejects browser-origin requests. Use a loopback tunnel when administering a remote host.

The read token grants workspace-wide access to `list_agents`, `get_agent`, `list_tasks`, `get_task_status`, `get_task_result` and `get_usage`. The write token also exposes `assign_task`, `send_agent_message` and `cancel_task`. Supply a stable request ID to assign or send. Token totals represent the reporting providers' recorded values.

To add a tool, register its schema in the MCP entry point, authorize it under the appropriate scope and call the shared application use case. Include read-only denial and successful invocation in a transport test. Restart the MCP service after token rotation. See the [roadmap](progress.md) for the client hub and the remaining tools.
