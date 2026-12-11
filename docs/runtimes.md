# Runtime and sandbox extensions

The [core ports](../packages/core/src/index.ts) separate a coding session from the isolation boundary. A runtime adapter implements `AgentRuntime`. A sandbox adapter implements `SandboxPort`. Provide one package for each implementation and integration tests for its real lifecycle before binding it in the worker.

## Self-hosted runner acceptance

1. On the owned runner host, verify the OS and virtualization requirements in [Docker's installation guide](https://docs.docker.com/ai/sandboxes/install/), install the official sbx CLI and authenticate Docker. Run `./scripts/sandbox-check` to create a mountless local microVM, query its private Docker Engine and remove it.
2. Bind a single authorized revision, a task-specific credential and a restrictive network policy. The runner must distinguish a local sandbox from cloud compute. The control-plane Docker socket and database credentials stay outside agent environments.
3. Run a code change and a failing test, collect partial output, review the diff and verify the source checkout before applying approved changes. Repeat with cancellation, host restart and two concurrent runs belonging to different accounts.
4. Persist external session and sandbox IDs, reconcile on startup, and report an unavailable runner as a blocked task. Record the tested sbx and runtime versions.

For Codex, evaluate the installed App Server protocol and its official account flow. For Claude Code, keep interactive CLI sign-in separate from automated SDK tasks billed through Bedrock or an Anthropic API key. See [Docker's Codex guide](https://docs.docker.com/ai/sandboxes/agents/codex/) and [Anthropic's integration terms](https://code.claude.com/docs/en/legal-and-compliance).
