# Contributing

Fork the repository, clone your fork and create a branch with `git switch -c feature/short-description`. Read the [quick start](README.md#quick-start), [architecture](docs/architecture.md) and the owning package before changing a public interface.

## Verification

Run `./scripts/check` from a clean checkout. GitHub executes this command on hosted runners for pushes and pull requests. The suite uses throwaway services, a test-only provider and a real browser. The build needs internet access for public images and packages. Inference during the suite runs locally.

For a focused edit, run the following after initial setup:

```sh
docker compose build api
docker compose run --rm --no-deps api pnpm test
docker compose run --rm --no-deps api pnpm exec tsx --test tests/core.test.ts
docker compose run --rm --no-deps api pnpm exec tsx --test connectors/ollama/contract.ts
docker compose run --rm --no-deps api pnpm typecheck
```

The image contains a snapshot of the checkout. Rebuild it after edits. Developers with Node 22 and the pinned pnpm can also run `pnpm install --frozen-lockfile`, `pnpm db:generate`, `pnpm test`, `pnpm lint`, `pnpm typecheck` and `pnpm format` directly. The container check remains the release gate.

## Pull requests

1. Describe the user-visible behavior and reproduce the original failure.
2. Add a regression or contract case at the boundary affected by the change.
3. Update the relevant guide, migration and example configuration in the same change.
4. Include commands and observed results in the PR. Report live integrations as verified only after a real call.
5. Keep fixes reviewable. A port change should explain which first-party adapters need migrating.

Contributions use the project's [Apache-2.0 license](LICENSE). Report security issues using the [security policy](SECURITY.md).
