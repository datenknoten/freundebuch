# Development Workflow

## Trunk-Based Development

Work on short-lived branches from `main` and integrate often, through a reviewed merge request. All code on `main` must be deployable, so hide incomplete features behind feature flags. CI runs on every merge request and every commit to `main` ([`.gitlab-ci.yml`](../.gitlab-ci.yml)). See [git-workflow.md](./git-workflow.md) for branches, commits and hooks.

## Toolchain

[mise](https://mise.jdx.dev) pins the tools in [`mise.toml`](../mise.toml). With mise activated in your shell:

```bash
mise install        # installs the pinned tools and the git hooks
aube install        # installs the JS dependencies from aube-lock.yaml
```

Use `mise.local.toml` (gitignored) for personal overrides.

The only supported package manager is [aube](https://github.com/aubepkg/aube). The scripts are in [`package.json`](../package.json) and run as `aube <script>`. Composite tasks are in mise; list them with `mise tasks`.

To regenerate the lockfile from scratch, run `rm aube-lock.yaml && aube install --lockfile-only`.

aube does not install peer dependencies automatically (`autoInstallPeers: false` in [`aube-workspace.yaml`](../aube-workspace.yaml)). A package that needs a peer must declare it in its own `package.json`. [`.pnpmfile.cjs`](../.pnpmfile.cjs) hides the optional peers of better-auth that no package uses, so that SvelteKit, Vite and Vitest stay out of the production image. After a change to one of these two files, run `aube install --lockfile-only --force`: aube applies them only to entries that it resolves again.

## Database

`aube pgtyped` and `aube pgtyped:watch` read `DATABASE_URL` from `.env` or from the environment, which wins. `pgtyped.config.json` holds no credentials.

## Tests

### Test parallelism on smaller machines

Vitest runs test files in parallel, by default with one worker per CPU core minus one. On a weaker machine this load can stretch single frontend tests past the 5 s timeout, and a different test fails on every run. Vitest reads `VITEST_MAX_WORKERS`, which overrides the config. Set it for your machine in `mise.local.toml`; the hooks run through `mise x`, so they pick it up too:

```toml
[env]
VITEST_MAX_WORKERS = "1"
```

### Coverage

Coverage is reported on each merge request and does not fail the pipeline; see [ADR 0002](./decisions/0002-pr-coverage-via-danger.md).
