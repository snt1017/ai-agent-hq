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

## Run an approved program on Debian

Use this opt-in runner when Docker Engine with runc works inside an unprivileged LXC. The director selects a program by ID. The runner supplies its command, image and limits. The first catalog entry, `multiply-6x7`, prints the product of six and seven. Any agent with a working model connection can report the result, including Azure OpenAI and Amazon Bedrock agents.

From the checkout on the Docker host, run:

```sh
docker compose version
test -f .env || ./scripts/setup
docker pull python@sha256:b47659d21a60135f52f162f9a9234784dcef99bdbaf6cd57c8486bfd0eddb29d
docker compose -f compose.yaml -f compose.approved.yaml up --build -d --wait
docker compose -f compose.yaml -f compose.approved.yaml logs --tail=10 approved-runner
```

The runner executes the fixed calculation and checks its output before opening its Unix socket. Look for `Approved runner ready`. A missing pinned image, inaccessible Docker socket or unsupported resource setting prevents readiness. The runner expects a local rootful Docker Engine at `/var/run/docker.sock` supporting API v1.44. Compose must support `--wait`. On a remote server, use the [quick start](../README.md#quick-start) through an SSH port forward to the loopback web port.

For a terminal-only smoke test from the actual worker, run the following. It should print an exit code of 0 and stdout containing 42 without calling a model.

```sh
docker compose -f compose.yaml -f compose.approved.yaml exec -T worker pnpm exec tsx -e 'import { executeApproved } from "./packages/platform/src/sandbox"; executeApproved("multiply-6x7", AbortSignal.timeout(35000)).then(console.log)'
```

In the office, select a connected agent and send:

```text
/run-approved multiply-6x7
```

Task history should show the program ID, exit code 0, stdout containing 42 and the agent's explanation. Reopen the conversation to review it. Repeat with the other provider to verify that connection. Send `/run-approved unknown` to check rejection. A write-scoped MCP caller can assign the same tasks. All agents served by the enabled worker share this catalog.

Each job gets a new container with UID and GID 65534, a read-only root filesystem, no network, no mounts, all capabilities dropped, no new privileges, 256 MiB of memory, one CPU and a 64-PID limit. The runner accepts one job at a time, limits execution to 30 seconds, captures stdout and stderr, and removes its named job container. It reconciles an interrupted job on startup. The runner itself has access to the host Docker daemon, which makes its image and program catalog trusted infrastructure. Only the runner receives the engine socket. The worker gets the separate program socket. Keep the Compose project name and socket volume unique per installation.

To add a program, edit the fixed catalog in [engine.mjs](../apps/approved-runner/engine.mjs), review the source and output bounds, extend the [contract test](../tests/approved-runner.test.mjs), then rebuild the runner. The request carries only a program ID. Use the [microVM runner](#run-generated-python-from-the-office) for model-generated Python via `/run`. To disable approved execution while retaining workspace data, run `docker compose -f compose.yaml up -d worker` and `docker compose -f compose.yaml -f compose.approved.yaml stop approved-runner`.

## Grant Python to a colleague on a host without KVM

The standard Compose deployment includes an offline CPython/WASI service for Linux amd64 and arm64. Build or update the checkout with `docker compose up --build -d --wait`. Keep any existing Compose overrides in the command or in `COMPOSE_FILE`. The build downloads checksum-pinned CPython and Wasmtime releases. Check readiness with `docker compose ps python-sandbox worker`.

1. In **Connections → Tool integrations → Add integration**, select **Python sandbox**, give it a name and save. It has no credentials.
2. Choose **Grant access**, select the agent that will write the code (for example Mímir) and confirm. Both Atlas and Mímir need active model connections for delegation.
3. Open Atlas in the office. With automatic colleague selection enabled, send “Ask Mímir to execute Python to find the 47th prime, starting with 2. Report the actual output.” The directory now tells the model which colleagues have Python. Alternatively select Mímir under **May consult**.
4. In Atlas's conversation, look for **Python execution · Mímir**. This entry contains the submitted source and the runner's actual stdout, stderr and exit code. For this example expect stdout 211 and exit code 0. Reload the office to review the saved evidence. A model response without this entry does not confirm a WASI execution.
5. For a direct task, open Mímir and send `/run Print the 47th prime starting with 2`. Revoke the grant in Connections to disable future WASI executions for that agent. On hosts with the separately enabled microVM socket, the existing worker-wide direct `/run` policy also applies.

Each call starts a fresh Wasmtime process inside a resource-limited container. The guest can read the bundled Python library and its task attachments. Office jobs get a private writable output directory. The guest has no network, inherited environment, Docker socket or repository mounts. Each execution is limited to 128 MiB of guest memory, 15 seconds and 32 KiB of combined console output. The runner allows eight billion fuel units for office file or wheel jobs and two billion for a plain interpreter call. See [attachment and download limits](office.md#attach-a-file-and-download-a-report). One request runs at a time. The worker records a submission before dispatch and a result after the runner responds. Interrupted submissions without a result remain visible as unverified. This runner supports standard-library calculations and approved pure Python wheels. Operating-system processes and native packages require a different execution environment.

The runner image verifies release digests before compiling the trusted interpreter. To update either input, change the version and checksums for each supported CPU in [the build inputs](../apps/python-sandbox/fetch.py) and run the full Compose suite. [CPython WASI builds](https://github.com/brettcannon/cpython-wasi-build/releases) · [Wasmtime releases](https://github.com/bytecodealliance/wasmtime/releases).

### Python library approvals

The Python grant defaults to Atlas review. To require a human decision for every library request, select **Always ask the director about Python libraries** when granting the sandbox in Connections. Existing grants use Atlas review. Agents can also explicitly request a director for an individual program.

Ask Atlas to delegate “Use six version 1.17.0 to print its version in Python” to the authorized colleague. Agents declare up to four exact versions in the source with a comment such as `# hq-requires: six==1.17.0`. A second comment, `# hq-review: director`, requests a human decision. Standard-library programs run as before.

Atlas uses its own configured model to review the submitted source and eligible local library versions. Only an explicit approval can release a catalog artifact. Atlas refers uncertain requests and its own requests to the director. An unavailable reviewer also sends the request to the director. The bundled catalog initially contains the [six 1.17.0 wheel](https://pypi.org/project/six/1.17.0/#files), distributed under the MIT license included in the wheel. Maintainers can extend the catalog in the worker's wheel resolver after inspecting the exact artifact.

For other releases the worker retrieves version metadata from PyPI and requires a human decision. Open the task conversation and inspect **Python library request**, the source, exact versions, filenames, SHA-256 digests and any advisory IDs supplied by PyPI. **Approve and run** resumes the saved program. **Deny request** closes it. The decision is scoped to that execution, and resuming requires the original agent grant. Reloading or restarting the office preserves pending reviews.

The worker accepts self-contained pure Python wheels up to 1 MiB each. Packages that need native extensions, source builds or mandatory dependencies are unsupported. For external releases the worker needs HTTPS access to PyPI and its file host. After approval it checks the downloaded bytes against the recorded digest and sends the wheels to the network-isolated sandbox. The runner exposes them only to that job and removes its temporary directory afterwards. No package installer or build hook runs on the Debian host.
