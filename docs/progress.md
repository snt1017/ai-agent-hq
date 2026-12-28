# Roadmap and validation

The [product backlog](backlog.md) tracks proposed work and acceptance criteria. The [competitive review](competitive-review.md) records the vendor documentation that informed those priorities.

| Milestone           | Delivered                                                                                                                                                          | Next acceptance evidence                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| 1 · Functional core | Compose, migrations, director login, agent management, three connection schemas, real provider transports, durable queue, events, English UI and contributor suite | Live validation for each authorized cloud account                                                 |
| 2 · Orchestration   | Read/write external MCP tools, manual assignment, cancellation and runtime ports                                                                                   | Atlas delegation graph, approvals, MCP client hub and verified code runtimes on an owned sbx host |
| 3 · Office          | Custom branding and 1–20 desks per floor, interactive 3D office, selectable agents, task state, chat, operations desk and recent activity                          | Kanban consuming the same event history                                                           |
| 4 · Expansion       | Token counts from provider responses and configurable PostgreSQL/Valkey endpoints                                                                                  | Shared memory, optional pgvector, scheduling, hard budgets, telemetry and additional providers    |

The product currently supports one director, one conversation per agent and one active task per agent. Creating the seeded Atlas profile does not enable autonomous delegation. A successful contract test proves adapter behavior against a fixture; a live conversation marks a specific connection/model pair verified.

## Live validation ledger

| Integration                | Evidence                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Azure OpenAI               | SDK contract covered. Live deployment and authorized credential required.                                                 |
| Amazon Bedrock             | SDK contract covered. Live region, model/profile and IAM identity required.                                               |
| Ollama                     | Live local smoke passed using smollm2:135m. The adapter returned text and reported 22 input and 15 output tokens.         |
| AWS managed infrastructure | Deployment mapping documented. Operator environment required.                                                             |
| Docker Sandboxes           | Local preflight implemented. This workstation lacks sbx and does not expose KVM. Runner lifecycle integration is pending. |

## Acceptance record

Validated locally on December 11, 2026 with the same container check used by GitHub Actions.

| Product acceptance                                            | Evidence                                                                                                                                                               |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Boot using Compose                                         | Web and MCP on loopback, health check passed, migrations applied                                                                                                       |
| 2–3. Create an agent and configure a provider/model           | Chromium form test creates a connection and an agent through the public UI                                                                                             |
| 4. Real conversation                                          | Two-turn local Ollama conversation through PostgreSQL, BullMQ, Valkey and the worker; model discovery and committed stream events verified                             |
| 5. Assign a different provider to another agent               | Three production packages registered; real Azure/Bedrock account acceptance pending                                                                                    |
| 6–7. Assign an objective to Atlas and delegate                | Manual assignment implemented; autonomous planning and delegation pending                                                                                              |
| 8–10. Connect an MCP server, run a tool and approve an action | Outbound MCP hub, tool execution and approval flow pending                                                                                                             |
| 11. Inspect results and events                                | Browser verifies the answer, replays missed WebSocket events and reloads persisted history                                                                             |
| 12. Restart without losing history                            | Restart test checks idempotency, queued dispatch and blocked uncertain outcomes. Restored PostgreSQL and an externally configured Valkey endpoint process another task |
| 13. Assign from an external MCP client                        | Authenticated MCP client lists agents, submits a task and reads its completed result; read-only credentials cannot cancel tasks                                        |

The office browser test selects a 3D character, sends a message, reloads its history, opens a second floor, selects an agent in the mobile roster and exercises the static overview with WebGL disabled. The README screenshot shows four test agents.

The customization check saves a logo and palette from a mobile viewport, fills a floor with twenty agents and opens the twenty-first agent on the next floor. Restart and backup-restore tests recover the saved workspace name and desk capacity.

The browser suite checks the position of the workspace navigation and the active section across all five views at desktop and mobile widths.

Office motion includes articulated walking, handheld games and a shared arcade. A director can authorize one optional text consultation per task. Chromium exercises the movement, the two-agent exchange and its replay after reload using the deterministic provider. The restart and restore checks verify the recorded reply. Live multi-provider consultation acceptance requires operator-configured models.

Automatic consultation uses the task and configured roles to choose one available colleague. The deterministic browser scenario assigns an accessibility review among multiple roles, verifies the peer and the office replay after reload, then exercises an independent answer. Live model routing quality depends on the selected provider and model.

The long-term preference check uses two agents, director chat and a deterministic provider. It exercises saving and forgetting from the office, automatic capture from Spanish, and recall after 30 subsequent turns and database restart. Live checks against cloud accounts are separate.

December 15, 2026. The local Compose suite passed the mobile Chromium preference workflow, the 30-turn worker recall check after restart, and the PostgreSQL restore check with its external Valkey endpoint. Inference used the test-only adapter.

An opt-in Python executor connects the worker to a Docker Sandboxes runner over a local Unix socket. The socket contract uses a fixture in CI. Live microVM execution requires a supported runner host with sbx and virtualization. See the [setup and operating limits](runtimes.md#run-generated-python-from-the-office).

On December 15, 2026 the Compose check passed the worker assignment-to-history test with a socket fixture, and the runner lifecycle test with a simulated sbx CLI. The local preflight stopped at the missing sbx executable. This Ubuntu 22.04 workstation also lacks a visible /dev/kvm.

The optional approved-program runner passed a live Docker Engine test on the development workstation. A client with the worker's UID/GID received exit code 0 and stdout 42 for `multiply-6x7`, HTTP 422 for raw Python and HTTP 404 on the general Python endpoint. The operator separately verified runc resource limits on Debian 12 in unprivileged LXC. End-to-end acceptance on that server with live Azure and Bedrock credentials is pending. See the [Debian setup](runtimes.md#run-an-approved-program-on-debian).

The full Compose check passed all 13 unit and contract tests, browser and MCP checks, worker assignment and persistence checks, restart recovery and external-service restore. The worker integration used a test provider and socket fixture. A separate smoke using the real worker client and approved-runner Compose overlay returned `{ exitCode: 0, stdout: '42\n', stderr: '' }` through Docker Engine.

The web integration catalog supports custom HTTPS APIs, PostgreSQL, MongoDB, Jira Service Management Cloud and Slack destinations. The full Compose check passed a mobile browser workflow creating a two-route API, granting access, reloading and revoking access. The worker read real PostgreSQL and MongoDB data, coalesced concurrent scheduler ticks and denied another agent's grant. Credential-free transport fixtures verified HTTP headers, both Jira triage actions, deduplication, an uncertain delivery and revocation before execution. Restart, restore and external-endpoint checks passed. Live Jira/Slack delivery and customer API or cloud-model configuration require a director-provided test environment. [Web configuration and live smoke steps](tool-integrations.md).

December 16, 2026. An agent-scoped Python grant enables delegated and direct calculations through CPython/WASI. On the development host without KVM, two Azure-backed agents completed the 47th-prime delegation. The task stored the executing colleague, generated source, stdout containing 211 and exit code 0. A live runner smoke verified read-only library access, unavailable host paths, stderr, nonzero exit codes, output and CPU limits, and execution after a failed job. The Debian 12 LXC target has not been exercised directly. [Setup and acceptance](runtimes.md#grant-python-to-a-colleague-on-a-host-without-kvm).

The Chromium workflow granted Python from Connections, delegated a prime calculation to the authorized agent, verified the source, stdout and exit code after a reload, and revoked access. Separate permission checks rejected a different agent, an inactive task and a revoked grant.

December 16, 2026. The Connections layout was reviewed in Chromium at 360 and 1280 pixels with a configured model and a tool integration. The provider card stays compact and the integration actions wrap inside the panel on mobile. The browser regression also checks grant row spacing, button size and page overflow at 360, 1280 and 2048 pixels.

December 16, 2026. A mobile Chromium session on the development host delegated a version check to an agent with a director-only Python grant. The request survived a page reload, and approving it resumed the stored source and printed `1.17.0` from the bundled six wheel in WASI. A fresh execution could not import six without the wheel. The worker also resolved the external more-itertools 10.5.0 release from PyPI and verified its SHA-256. Browser and Atlas policy fixtures use a deterministic provider. Live model review quality and the target Debian deployment require separate validation. [Library approvals](runtimes.md#python-library-approvals).

The database integration run exercised Atlas approval with a real WASI import and verified stdout. An explicit escalation from the reviewer paused the run. Duplicate director denials were idempotent and a later conflicting approval did not execute it.

December 16, 2026. In mobile Chromium a director attached a CSV and a 68,000-byte text file, delegated the task, reloaded, and approved the colleague’s Python library request. The WASI run read the uploaded CSV and produced an Excel workbook and an SVG chart. After another reload Chromium downloaded the original CSV byte-for-byte and both generated files, rendered the chart, and verified that a signed-out session could not download the workbook. An independent openpyxl reader opened a workbook from a separate offline runner smoke and checked its cells. The provider in the browser scenario was deterministic. [Try the file workflow](office.md#attach-a-file-and-download-a-report).
