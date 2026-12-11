# Operating AI Headquarters

## Services and credentials

The web entry point and MCP server bind to host loopback. PostgreSQL and Valkey are accessible on the project network. Published web port defaults to 4310 and MCP to 4311. For independent instances choose different project names and host ports. Terminate HTTPS before exposing the web entry point and set `COOKIE_SECURE=true`. Forward the original Host and WebSocket upgrade headers.

The director password is stored as a salted scrypt hash. Session cookies are HttpOnly, SameSite=Strict, and expire after one day. Logout revokes the server session. Provider connection settings are encrypted with AES-256-GCM under the generated 32-byte encryption key. Back up the key separately. Restrict host and database access to trusted operators.

## External PostgreSQL and Valkey

Start with `./scripts/setup`. In the private environment file set `COMPOSE_PROFILES=`, `DATABASE_URL` and `VALKEY_URL`. Preserve the existing setup token and encryption key when migrating. Use TLS endpoints with certificate verification and supply trusted CAs through deployment configuration. Use a dedicated Valkey database in standalone topology with `maxmemory-policy noeviction`. The current queue adapter connects to a single primary endpoint. Ensure enough memory for queued jobs.

Run `docker compose up -d --build`. The migration service applies included Prisma migrations before the API and worker start. Check `/api/v1/health`, then complete a conversation and restart the worker. Generic external endpoint support is testable with disposable services. AWS-specific validation belongs to a separate operator smoke test.

| Compose service          | AWS deployment mapping                                                    |
| ------------------------ | ------------------------------------------------------------------------- |
| Web, API, worker and MCP | Separate ECS services using the same application images                   |
| Migration                | One-off task with access to RDS before service rollout                    |
| PostgreSQL               | RDS for PostgreSQL, dedicated database and application role               |
| Valkey                   | ElastiCache for Valkey, node-based primary with compatible queue settings |
| Future artifacts         | S3 adapter with scoped object access                                      |
| Coding runner            | Owned virtualization-capable host running local sbx                       |

## Backup and restore

Run `./scripts/backup /private/path/hq.dump` with the bundled database. Keep `.env` and its encryption key in an encrypted backup. Backups contain conversations and provider ciphertext. For an external database use its snapshot tools or the same PostgreSQL dump format.

Restore to a fresh database on the bundled server with `./scripts/restore /private/path/hq.dump hq_recovered`. It creates the destination and refuses existing database names. Point a separate instance at the recovered database with the original encryption key. Check an agent, a historical response and a real connector before redirecting traffic. Restore queued tasks with the worker stopped until reviewed.

## Troubleshooting

- **Setup fails**: check the one-time setup token from the matching instance and a password of at least 12 characters.
- **Queued**: inspect `docker compose ps` and `docker compose logs --tail=60 worker`. Confirm the worker uses the same database and Valkey endpoint as the API.
- **Blocked after restart**: review the partial answer and provider account activity. Submit a new request only after deciding another invocation is acceptable.
- **Ollama unavailable**: verify the model is installed and use the server's address as seen from a container. Allow its exact origin in `OLLAMA_ALLOWED_ORIGINS` before creating the connection.
- **Migration failure**: inspect `docker compose logs migrate`, network reachability, TLS configuration and database privileges.
- **Stream interrupted**: reconnect the workspace. Fetch committed events through `GET /api/v1/events?after=<cursor>` using an authenticated session.
