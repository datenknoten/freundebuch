# Regrade

`acceptancePass` changed from `false` to `true` for 13 runs. `runs.jsonl` keeps the first value of these runs in `acceptancePassBeforeRegrade`. `report.md` uses the corrected values.

## copy-email: 12 runs

The hidden test rendered `EmailRow` alone. These 12 agents showed the button only on friend pages, through an option in the friend descriptor. The task asks for "the friend detail page", so that solution is correct, and the test was wrong.

The corrected test renders the section with the friend descriptor. The clones no longer existed, so the `write` and `edit` calls of all 21 `copy-email` sessions were replayed on their start commit and graded again:

- All 21 runs pass.
- The corrected test fails on the untouched code of both refs.
- The replay of `new-slim-minus-frontend-file--copy-email--3` was incomplete. That run passed the first test too.

## new-none--gift-ideas--1: 1 run

The replayed work passed the unchanged hidden test in 3 of 3 attempts. The cause of the first failure is not known.

## Effect

The verdicts are the same before and after the regrade.

No run removed `verify` in `encounter-future-date` or `tags-schema`. All 5 new violations of `new-none` are in these two tasks, so the verdict for `verify` does not cover them.
