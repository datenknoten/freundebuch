# Git Workflow

The branching model, commit conventions and git hooks of this repository.

## Branches

We use trunk-based development with `main` as the single permanent branch.

- `main` is always deployable. Hide an unfinished feature behind a flag instead of keeping a branch open.
- Branches are short-lived and start from `main`, never from another feature branch.
- Branch names are not enforced; descriptive ones such as `feat/circle-filtering` or `fix/auth-token-refresh` help.

## Review and history

Every change goes through a merge request with review. Merges are fast-forward, so rebase on `main` before you merge.

Rewrite your branch (rebase, fixup, squash, reorder) only before review starts, and push it with `git push --force-with-lease`. After review starts, add new commits and do not force-push. Never force-push `main`.

To change a commit that is not the last one, use a fixup commit:

```bash
git commit --fixup=<sha>
GIT_SEQUENCE_EDITOR=true git rebase --autosquash <sha>~1
```

## Commits

Commits follow [Conventional Commits](https://www.conventionalcommits.org/). The types and scopes are in [`commitlint.config.mjs`](../commitlint.config.mjs), and the `commit-msg` hook checks them. The description is sentence case, imperative, without a period.

```
feat(frontend): Add circle filtering to friend list
fix(backend): Handle missing email in registration flow
```

A commit does one thing. If it needs several scopes, split it. A breaking change goes in a footer:

```
feat(backend)!: Replace session tokens

BREAKING CHANGE: existing sessions are invalidated on deploy
```

Commit messages become the release notes, so say what changed and why.

## Git hooks

[hk](https://hk.jdx.dev) manages the hooks; [`hk.pkl`](../hk.pkl) defines them. `mise install` installs them, and `mise run hooks:install` reinstalls them.

Before a push, the hooks run unit tests and the PHP unit suite, along with the static checks and the build; CI runs the rest.

`HK=0` on a single command bypasses the hooks. Use it only as a last resort.

## Releases

semantic-release runs in the `release` job of the `main` pipeline, configured by [`.releaserc.json`](../.releaserc.json). It reads the commits since the last release, picks the version, creates the tag and the CHANGELOG entry, and publishes a GitLab release. Never write a `chore(release)` commit or a CHANGELOG entry by hand. Deploying a release to a server is a separate, manual step.

## PgTyped Generated Files

After you change a `.sql` query file, run `aube pgtyped` and commit the `.queries.ts` file together with it. If the output did not change when it should have, delete the `.queries.ts` file and run `aube pgtyped` again.

**See also:** [development.md](./development.md) and [database-conventions.md](./database-conventions.md).
