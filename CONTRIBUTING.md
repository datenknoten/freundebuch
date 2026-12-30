# Contributing to Freundebuch

Thanks for your interest in contributing to Freundebuch! This guide covers everything you need to know to get started.

## Creating Issues

Issues live in the GitLab issue tracker: <https://gitlab.com/datenknoten/freundebuch/-/issues>. Before opening one, please search existing issues to avoid duplicates. The [issue template](.gitlab/issue_templates/default.md) says what to include.

## Contributor License Agreement

Before your first merge request can be merged, you sign the [Contributor License Agreement](CLA.md) (CLA) once.

**Why:** The CLA keeps the license of Freundebuch open to change. You keep the copyright in your work. You grant Tim Schumacher, the maintainer, a simple right of use (einfaches Nutzungsrecht) that includes the right to grant sublicenses. Without that right, every later license change would need the consent of every contributor. An example of such a change is the additional permission in [LICENSE.md](LICENSE.md). Freundebuch has no paid edition and sells no licenses. The CLA only keeps options open. The CLA follows German law.

**How to sign:**

1. Read [CLA.md](CLA.md).
2. In your first merge request, append an entry for yourself to [`cla/signatures.yml`](cla/signatures.yml). List every e-mail address that you author, commit or co-author commits with.
3. Commit the entry yourself, with an address that the entry lists. That commit is your signature. Nobody can sign for another person: each co-author commits their own entry.

The `danger` job checks the address of every commit author, every committer and every `Co-authored-by` trailer against `cla/signatures.yml`. It also checks that each new entry was committed by its owner and that no existing entry was changed. If an address is missing, the job fails and posts a template for the entry. Later merge requests need no new entry. If you start to use a new e-mail address, add it to your existing entry.

**Employers:** If your employer has rights to your work, make sure that your employer allows the contribution, or let your employer sign the CLA itself. A company signs with one entry that names the company and lists the addresses of the persons who contribute on its behalf.

**Merge requests from forks:** A pipeline that runs in your fork does not run the `danger` job. Before the merge, a maintainer runs the pipeline in the parent project. That pipeline checks the CLA. That pipeline runs the CI configuration and the Danger rules from your branch. The maintainer reviews changes to `.gitlab-ci.yml`, `.gitlab/pipeline/`, `dangerfile.ts`, `packages/danger/` and `cla/signatures.yml` before starting it.

## Merge Request Workflow

Freundebuch follows a **trunk-based development** model. Keep branches short-lived and changes small. [docs/git-workflow.md](docs/git-workflow.md) has the rules for branches, commits, review and hooks.

### 1. Set Up Your Environment

```bash
# Prerequisites: PostgreSQL 18+ (or Docker), PHP 8.4 + Composer 2 (for sabredav),
# plus mise (https://mise.jdx.dev). mise installs node, aube, and hk
# at the versions pinned in mise.toml.

git clone git@gitlab.com:datenknoten/freundebuch.git
cd freundebuch
mise install        # installs all pinned tools and registers git hooks via hk
aube install        # installs JS dependencies (reads aube-lock.yaml)

# Start the database
mise run db:up

# Run migrations and seed data
aube migrate
aube seed

# Start all dev servers
aube dev
```

If you don't use mise, install Node 24, [aube](https://github.com/aubepkg/aube), PHP 8.4, and Composer 2 manually, then run `aube install`. Git hooks register automatically only if [hk](https://hk.jdx.dev) is on your `PATH` when you run `aube install`.

### 2. Create a Branch

```bash
git checkout -b feat/short-description
```

### 3. Make Your Changes

- Keep commits small and focused
- Follow the [commit conventions](docs/git-workflow.md#commits)
- Run checks locally before pushing:

```bash
aube run check:ci   # Biome lint + format
aube type-check     # TypeScript
aube test           # Unit tests; CI also runs test:integration and test:php
```

### 4. Open a Merge Request

Target the `main` branch. The [merge request template](.gitlab/merge_request_templates/default.md) says what to describe.

### 5. CI, Review and Merge

The pipeline is defined in [`.gitlab-ci.yml`](.gitlab-ci.yml) and `.gitlab/pipeline/`. A merge needs a review and a green pipeline; see [review and history](docs/git-workflow.md#review-and-history).

## Code Standards & Tooling

Biome, TypeScript and the tests hold the code rules, and each failure names its fix. For schema and SQL changes, read [docs/database-conventions.md](docs/database-conventions.md).

### Testing

```bash
aube test               # Unit tests of every workspace (frontend with coverage)
aube test:unit          # Unit tests only (Vitest)
aube test:integration   # All backend and MCP tests, integration included (needs Docker)
aube test:e2e           # End-to-end tests (Playwright)
aube test:php           # PHP tests (PHPUnit)
```

## Questions?

If something is unclear, open an issue and ask. We're happy to help.
