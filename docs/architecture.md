# Architecture

AI HQ uses a hexagonal architecture in a pnpm workspace. The domain package owns TypeScript ports and task input rules. Applications enter through HTTP or MCP. The composition root connects those rules to Prisma, BullMQ and provider implementations. The worker runs independently of the browser.

```mermaid
flowchart LR
  UI[React workspace] --> API[NestJS HTTP]
  Client[MCP client] --> MCP[MCP server]
  API --> T[TaskService]
  MCP --> T
  T --> DB[(PostgreSQL)]
  DB --> D[Dispatcher]
  D --> Q[BullMQ / Valkey]
  Q --> W[Worker]
  W --> P[Provider port]
  P --> M[Configured model]
  W --> DB
  DB --> WS[WebSocket replay]
  WS --> UI
```

## Follow a message

1. The director submits an agent, message and request ID. The task service validates input. A database transaction locks that agent, snapshots its provider, connection, model and instructions, and writes a task, queued run and event. A retry with the same request ID and payload returns the original task.
2. The dispatcher reads queued runs and sends their IDs to BullMQ. A worker claims the run with a conditional database update. PostgreSQL holds enough information to recreate undelivered queue entries.
3. The worker loads up to 25 recent completed turns for that agent and connection, decrypts the provider configuration and invokes its adapter. The adapter converts provider-specific events into text chunks and usage. A change of connection starts a separate context boundary.
4. Partial output is checkpointed with its event. Completion saves the answer, actual reported token counts and the last verified model. Unknown usage stays null. No price is inferred from token counts.
5. The WebSocket endpoint reads committed events after an integer cursor. Clients can reconnect with `after` or read the same stream through HTTP. Interrupted external calls with an expired heartbeat enter `blocked` for review.

## Boundaries and decisions

| Decision                                                         | Reason                                                                       | Consequence                                                           |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [ADR 1: Ports and first-party packages](decisions/0001-ports.md) | Providers, agent runtimes and execution environments evolve independently.   | Domain modules can only import each other.                            |
| [ADR 2: Database-led dispatch](decisions/0002-dispatch.md)       | Queue delivery and a paid model invocation have different failure semantics. | Queue entries can be rebuilt, uncertain calls remain visible.         |
| [ADR 3: Self-hosted code execution](decisions/0003-sandboxes.md) | Project code needs an isolated kernel and private Docker engine.             | Code execution requires a validated runner on an operator-owned host. |

## Interface stability

The HTTP surface is under `/api/v1`. The initial data scope is one director and one workspace. Database migrations are append-only after release. Adapters normalize failures to a stable code and expose connection fields as data. The provider registry is the single discovery point shared by API and worker. See [Adding a provider](adding-a-provider.md) for a runnable example.

An optional fourth argument to TaskService.assign and TaskStore.enqueue carries the permitted colleague ID. Existing independent assignments omit it. Stores supporting consultations must reserve both agent IDs in a consistent order, bind the peer to the request's idempotency check and snapshot its settings. The worker records the question and response on the parent task. WebSocket events trigger an office refresh when either is committed. The worker never follows a second consultation from the colleague.

New assignments enable role-based colleague selection by default. A named peer retains its original reservation semantics. The optional fifth argument to TaskService.assign and TaskStore.enqueue (HTTP field `autoConsult`) can disable automatic selection. The persisted Task.autoConsult flag distinguishes the initial policy from the colleague selected later, so retrying a request cannot change the choice. A null flag keeps pre-migration tasks on their original execution path. Stores implementing this port must preserve that distinction. The worker validates the selected ID against the directory supplied to the model and checks availability under the same database lock as enqueue before reserving the colleague.

The task store recognizes directly stated preferences before committing an assignment. Enqueue and explicit saves take the same agent lock. The unique preference key deduplicates identical entries within an agent and connection. The worker loads current preferences for the answering agent and the snapshotted connection immediately before generation, including when the agent answers a consultation. Preferences never change tool permissions. See [long-term preferences](office.md#long-term-preferences).

Tool integrations have separate report, service desk and notification ports. The director grants a saved integration to an agent. The worker resolves grants before accessing credentials. Scheduled and manual runs enter the same task pipeline. A service desk grant can route to a Slack grant belonging to the same agent. [Tool integration workflow](tool-integrations.md).
