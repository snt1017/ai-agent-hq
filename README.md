# AI Headquarters

AI Headquarters is a personal, self-hosted workspace for running AI agents. Open the interactive 3D office and select an agent at its desk to start a conversation. Configure a model connection, give an agent its instructions, and watch its response stream into a durable task history. Each agent can use a different provider. Atlas is the initial director's assistant.

![Interactive office with four example agents at their desks](docs/images/office.webp)

## Quick start

You need Docker with Compose **2.24.4 or newer**, a POSIX shell and OpenSSL. On Windows use WSL2. Node.js, pnpm, PostgreSQL and Valkey run inside containers.

```sh
./scripts/start
docker compose ps
curl --fail http://127.0.0.1:4310/api/v1/health
```

Open [the workspace](http://127.0.0.1:4310). On first launch enter the `SETUP_TOKEN` from the local `.env` and choose a director password of at least 12 characters. Setup works once per database. Store the generated file privately. Its encryption key is needed to recover your provider connections.

Change the logo, titles, colors and number of desks (1–20 per floor) in **The office → Customize office**.

1. Open **Connections → New connection** and select a provider. The connector supplies the form.
2. Open **Agents → New agent**. Choose the connection, enter the exact model or deployment identifier, and write the agent's instructions. You can also configure Atlas.
3. In **The office**, click the agent or its nameplate and send a message. The agent's first successful response verifies that connection and model. Open **Activity** to inspect recent tasks.
4. Run `./scripts/stop` to stop the workspace. Start it again with `./scripts/start`. Both commands retain the named data volumes.

### First conversation with Ollama

Start the optional model server and download a model. The example uses a small model to keep the first download short.

```sh
docker compose --profile ollama up -d ollama
docker compose exec ollama ollama pull smollm2:135m
docker compose exec ollama ollama list
```

Use `http://ollama:11434` as the connection URL and the exact model tag shown by the last command. See the [Ollama adapter](connectors/ollama/README.md) for existing servers, the [Azure adapter](connectors/azure/README.md) for deployments and the [Bedrock adapter](connectors/bedrock/README.md) for inference profiles.

## Contribute

```sh
./scripts/check
```

This builds an isolated Compose project, checks code and docs, runs provider contracts, exercises the interface in Chromium, and checks recovery with real PostgreSQL and Valkey. It creates its own secrets and disposable volumes. Provider accounts and KVM are optional for this suite.

- [Contributor setup and focused checks](CONTRIBUTING.md)
- [Instructions for coding agents](AGENTS.md)
- [Using and extending the 3D office](docs/office.md)
- [Attach files and download Excel reports and charts](docs/office.md#attach-a-file-and-download-a-report)
- [Architecture and execution lifecycle](docs/architecture.md)
- [Add a provider](docs/adding-a-provider.md) · [Add a language](docs/adding-a-language.md)
- [Operations, backups and external services](docs/operations.md)
- [MCP client setup](docs/mcp.md) · [Runtime and sandbox extensions](docs/runtimes.md)
- [Run approved programs on Debian with Docker Engine](docs/runtimes.md#run-an-approved-program-on-debian)
- [Run generated Python in Docker Sandboxes](docs/runtimes.md#run-generated-python-from-the-office)
- [Prioritized product backlog](docs/backlog.md) · [OpenAI, Anthropic and xAI capability review](docs/competitive-review.md)
- [Roadmap and validation status](docs/progress.md)
- [Security policy](SECURITY.md) · [Apache-2.0 license](LICENSE)

Connect a custom API, data source or service desk in **Connections → Tool integrations**. Grant access per agent and run reports on demand or at a fixed interval. [Web setup and examples](docs/tool-integrations.md).

Grant **Python sandbox** to a colleague to execute offline Python on Linux without KVM. The office shows that agent's source code, stdout, stderr and exit code in the assigning agent's conversation. [Delegate a Python calculation](docs/runtimes.md#grant-python-to-a-colleague-on-a-host-without-kvm).
