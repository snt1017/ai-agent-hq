# Runtime and sandbox extensions

The [core ports](../packages/core/src/index.ts) separate a coding session from the isolation boundary. A runtime adapter implements `AgentRuntime`. A sandbox adapter implements `SandboxPort`. Provide one package for each implementation and integration tests for its real lifecycle before binding it in the worker.

## Self-hosted runner acceptance

1. On the owned runner host, verify the OS and virtualization requirements in [Docker's installation guide](https://docs.docker.com/ai/sandboxes/install/), install the official sbx CLI and authenticate Docker. Run `./scripts/sandbox-check` to create a mountless local microVM, query its private Docker Engine and remove it.
2. Bind a single authorized revision, a task-specific credential and a restrictive network policy. The runner must distinguish a local sandbox from cloud compute. The control-plane Docker socket and database credentials stay outside agent environments.
3. Run a code change and a failing test, collect partial output, review the diff and verify the source checkout before applying approved changes. Repeat with cancellation, host restart and two concurrent runs belonging to different accounts.
4. Persist external session and sandbox IDs, reconcile on startup, and report an unavailable runner as a blocked task. Record the tested sbx and runtime versions.

For Codex, evaluate the installed App Server protocol and its official account flow. For Claude Code, keep interactive CLI sign-in separate from automated SDK tasks billed through Bedrock or an Anthropic API key. See [Docker's Codex guide](https://docs.docker.com/ai/sandboxes/agents/codex/) and [Anthropic's integration terms](https://code.claude.com/docs/en/legal-and-compliance).

## Run generated Python from the office

Start a task with `/run Calculate the first ten Fibonacci numbers and print them`. The assigned model generates a Python program. The worker submits it to a local Unix socket, then records the actual exit status, stdout and stderr in task history. Ordinary messages continue to use chat. The write-scoped MCP assignment tool can submit the same command. Enabling the worker socket grants this capability to all runnable agents and authorized task writers.

Use a dedicated Linux runner account with Node 22, Docker Sandboxes signed in, and a working local KVM installation. Set `HQ_PYTHON_IMAGE` to an approved official Python image reference of the form `python@sha256:<64 lowercase hex digits>`. Create an empty socket directory owned by the runner, with group access for the Compose worker (image user node, normally GID 1000). Use setgid mode 2750 so the socket inherits that group. Keep the runner account's home private. Run the following from the checkout on the Docker host, with the same absolute directory exported in both shells:

```sh
export HQ_RUNNER_DIR=/srv/ai-hq/runner-socket
./scripts/sandbox-runner
```

In the Compose shell run `docker compose -f compose.yaml -f compose.sandbox.yaml up -d worker`. The runner probes a real private engine before listening. Only the worker gets the socket. Each request receives a fresh mountless microVM and a restricted inner container. Input travels on stdin. The container has no network or repository mounts. Output is limited to 32 KiB per stream and execution to 60 seconds. The runner accepts one job at a time. Other requests fail visibly. After a runner crash the journal in its home identifies the sandbox for cleanup at next startup. If removal fails, inspect that specific sandbox and reconcile the journal before restarting. Remove a stale socket only after confirming the runner is stopped.

The initial executor supports Python standard-library jobs. Repository patches, arbitrary images and distributed runner authentication remain roadmap items. The local office can run without this optional profile.

For a real execution smoke on the eligible host, send a fixed program to the running service:

```sh
curl --fail --unix-socket "$HQ_RUNNER_DIR/runner.sock" \
  --data-binary 'print(6 * 7)' http://localhost/python
```

Expect exit code 0 and stdout containing 42. Then repeat from the office with `/run Print the product of six and seven`. Verify the exit code and stdout in task history and check `sbx ls` for cleanup. Keep a separate worker and runner account per trust boundary.
