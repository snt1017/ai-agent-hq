# Working in AI Headquarters

Use English for code, comments, documentation, issue templates and UI defaults. Keep changes in this checkout and use Git branches.

| Changing                         | Start here                                        | Verify                                                |
| -------------------------------- | ------------------------------------------------- | ----------------------------------------------------- |
| Task rules or connector ports    | `packages/core`                                   | Core tests and dependency boundary check              |
| Model integration                | `connectors/<provider>`                           | Provider contract and documented live smoke test      |
| Persistence or job recovery      | `packages/platform`, Prisma schema and migrations | Restart integration test                              |
| HTTP, MCP or worker entry points | Corresponding package in `apps`                   | Exercise the normal transport and the shared use case |
| Screens or labels                | `apps/web`                                        | Dictionary, browser test and mobile layout            |
| Deployment or CI                 | Compose, Dockerfile and `scripts`                 | Clean quick start and full check                      |

Follow the [architecture](docs/architecture.md) and [contribution workflow](CONTRIBUTING.md). Register a connector at the composition root. Keep vendor types inside its adapter. Change the shared contract tests and document migration steps when changing a port. Run the [documented verification commands](CONTRIBUTING.md#verification) before marking work complete.

Record actual results in the [progress ledger](docs/progress.md). Label credential-dependent tests separately. Keep tokens, live provider responses and private repository content out of issues, fixtures and logs.
