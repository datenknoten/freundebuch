# Freundebuch

Self-hostable relationship manager: a friendship book for adults, not a CRM. In copy, say Friend, Circle, Collective and "you".

## Verify

The checks hold the rules, and each failure message names its fix. Before you finish, run:

- `aube run check:ci`. Bare `aube check` is aube's dependency verifier and checks no code.
- `aube type-check`
- `aube --filter <workspace> run test:unit`. A schema, SQL or API change also needs `aube --filter @freundebuch/backend run test:integration` (Docker).

Change the code, not the check. An exemption needs a reason, and the rule must not apply to that case.

## Where to read

| Before you change | Read |
|---|---|
| a table, migration or SQL query | [docs/database-conventions.md](docs/database-conventions.md) |
| a page, component or style | [docs/design-language.md](docs/design-language.md) |
| user-facing copy | [docs/brand.md](docs/brand.md) |
| commits, branches, merge requests | [docs/git-workflow.md](docs/git-workflow.md) |
| deployment or environment variables | [docs/self-hosting.md](docs/self-hosting.md) |
| an architectural choice | [docs/decisions/](docs/decisions/) |

## Judgment rules

- Routes parse input (`parseBody`, `requireUuidParam`) and call one service method; the service holds the logic.
- Every destructive action confirms through `ConfirmDialog`.
- The frontend imports `@freundebuch/shared` from `dist`: after a change in `packages/shared`, run `aube --filter @freundebuch/shared run build`.

## GitLab

Use `glab` for issues and merge requests. Every change goes through a merge request with review; rewrite your branch only before review starts.
