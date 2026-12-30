# Development Workflow

## Trunk-Based Development

This project follows **trunk-based development**:

- Commit directly to `main` or use very short-lived feature branches (< 1 day)
- Use **feature flags** to hide incomplete features in production
- Keep commits small and focused - integrate multiple times per day
- All code on `main` must be deployable (even if features are hidden behind flags)
- CI runs on every merge request and every commit to `main` (GitLab CI, `.gitlab-ci.yml`)

## Toolchain

Tool versions are managed by [mise](https://mise.jdx.dev). With mise installed and activated in your shell, two commands bootstrap everything:

```bash
mise install        # installs node, aube, hk (versions pinned in mise.toml)
aube install        # installs JS dependencies from aube-lock.yaml
```

`mise install` also runs hk's `postinstall` hook, which installs the git hooks defined in [`hk.pkl`](../hk.pkl). See [git-workflow.md](./git-workflow.md#git-hooks-hk) for the hook layout.

The list of pinned tools lives in [`mise.toml`](../mise.toml). Use `mise.local.toml` (gitignored) for personal overrides.

### Package Manager: aube

This repo uses [aube](https://github.com/aubepkg/aube), a fast Node.js package manager. The workspace is defined in `aube-workspace.yaml`, and dependencies are locked in `aube-lock.yaml`. Common commands: `aube install`, `aube --filter <pkg> run <script>`, `aube --recursive run <script>`, `aube ci`, etc.

```bash
aube install          # install deps
aube ci               # frozen-lockfile install (used in CI)
aube add <pkg>        # add a dependency
aube <script>         # run a root-level package.json script
aubr <script>         # = aube run <script>, auto-installs if deps are stale
```

aube is the only supported package manager, and mise installs no other. To regenerate the lockfile from scratch, run `rm aube-lock.yaml && aube install --lockfile-only`.

### Composite tasks via mise

mise hosts only orchestration tasks (composite, multi-tool, or environment-bound). For 1:1 script aliases use `aube <script>` directly.

```bash
mise tasks            # list every mise task with its description
mise run setup        # first-time install (JS + PHP deps + git hooks)
mise run ci           # mirror CI: check + type-check + test + build
mise run db:reset     # drop + recreate dev DB, run migrations + seed
mise run db:up        # start only the database
mise run docker:up    # start all docker services
mise run db:psql      # open psql shell on dev database
```

## Common Commands

```bash
# Development
aube dev                    # Run all workspace dev scripts concurrently
aube build                  # Build all workspaces

# Testing
aube test                   # Run the unit tests across workspaces
aube test:unit              # Run unit tests (Vitest)
aube test:integration       # Run integration tests (Vitest)
aube test:e2e               # Run E2E tests (Playwright)
aube --filter @freundebuch/backend run test:integration # All backend tests with coverage

# Code Quality
aube run check              # Run Biome check (lint + format, auto-fixes)
aube lint                   # Run Biome linter
aube format                 # Run Biome formatter
aube type-check             # Run TypeScript compiler

# Database
aube migrate                # Run database migrations
aube migrate:create         # Create new migration
aube pgtyped                # Generate TypeScript types from SQL queries
aube pgtyped:watch          # Watch and regenerate types
                            # Both read DATABASE_URL (from .env, or the
                            # environment, which wins) — pgtyped.config.json
                            # holds no credentials.
aube seed                   # Seed database with test data
aube --filter @freundebuch/backend run seed --reset
                            # Replace an existing demo user instead of skipping
                            # (what `mise run db:reset` uses)

# Docker
aube docker:up              # Start Docker services
aube docker:down            # Stop Docker services
```

## Git Conventions

See [git-workflow.md](./git-workflow.md) for the full branching model, hook layout, and history-rewriting guidance. The short version:

Follow [Conventional Commits](https://www.conventionalcommits.org/), enforced by a `commit-msg` hook:

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

**Types:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`

**Scopes:** `all`, `backend`, `frontend`, `shared`, `database`, `docs`, `deps`, `config`, `ci`, `dx`, `release`

The description is sentence case, imperative mood, no trailing period. The authoritative lists live in [`commitlint.config.mjs`](../commitlint.config.mjs).

### Examples

```
feat(frontend): Add friend search component
fix(backend): Handle null email in user creation
docs: Update API documentation
chore(ci): Add semantic-release workflow
```

## Code Quality

### Biome

Single tool for linting and formatting (replaces ESLint + Prettier):

- Auto-fix on save (configure your editor)
- Git hooks (hk) run checks before commit
- Pre-push hooks run all tests

### Type Safety

- TypeScript strict mode enabled across all workspaces
- No `any` types - use `unknown` and narrow appropriately. Biome's `noExplicitAny` is an **error**, so an un-suppressed `any` fails CI; the few legitimate casts (pg's overloaded `query`/`connect` in `utils/wrap-client.ts` and `utils/create-pool.ts`) carry documented `biome-ignore` comments
- ArkType for runtime validation at API boundaries
- PgTyped for type-safe SQL queries

## Testing Requirements

- Test coverage target: >80%
- All tests must pass before merging
- Write tests for new features and bug fixes
- Integration tests for API endpoints
- E2E tests for critical user flows

### Test parallelism on smaller machines

Vitest runs test files in parallel, by default with one worker per CPU core minus one (at most 12). On a weaker machine this load can stretch single frontend tests past the 5 s timeout, and a different test fails on every run. Vitest reads `VITEST_MAX_WORKERS`, which overrides the config. Set it for your machine in `mise.local.toml`; the pre-push hook runs through `mise x`, so the hook picks it up too:

```toml
[env]
VITEST_MAX_WORKERS = "1"
```

### Coverage reporting

Coverage is reported per merge request rather than enforced per workspace: CI runs the tests with coverage, and a [Danger](https://danger.systems) rule (`packages/danger/src/rules/coverage.ts`) comments on the MR with the coverage of the files it changed, at an 80% threshold.

It is **report-only** today — files below threshold are marked but the build still passes. The gate becomes blocking once the frontend baseline clears 80%. See [ADR 0002](./decisions/0002-pr-coverage-via-danger.md).

Both workspaces produce a report: both clover reports are produced by the `gate` job and handed to `danger` as a job artifact.

Frontend tests share the helpers in `apps/frontend/src/lib/test/` (render helpers, store harness, fetch mock, fixtures) — see [apps/frontend/AGENTS.md](../apps/frontend/AGENTS.md).
