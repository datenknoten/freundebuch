# Agent context eval

- Old ref: `build/adopt-house-ci` (3a2e2ca1eb801209bace0a311ea9f500c970042a); new ref: `HEAD` (50a00054590673b5132ae3334ac3f08551ac88ab).
- Model: claude-sonnet-5-6 (`--model sonnet`, thinking medium).
- 108 runs, 3 repetitions per cell, seed 1, cost cap 3 USD. Total cost 28.31 USD.
- Runs that hit the cost cap: 0. Runs that ended with another failure: 0.
- 3 repetitions per cell give a direction and wide intervals, not a measurement.
- New violations compare with the start commit by grader key. A test that already fails at the start hides further failures of the same test, more often on the old ref.

## Conditions

| Condition | Runs | Pass rate [95 % CI] | New violations [95 % CI] | Ran verification | Ran bare aube-check | Cost USD | Turns | Tokens | Context tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| old-legacy | 18 | 1.00 [0.82, 1.00] | 0.67 [0.33, 1.00] | 1.00 | 0.00 | 0.219 | 8.1 | 241672 | 5033 |
| old-none | 18 | 1.00 [0.82, 1.00] | 0.78 [0.44, 1.17] | 1.00 | 0.00 | 0.205 | 7.7 | 223370 | 0 |
| new-slim | 18 | 1.00 [0.82, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.287 | 9.1 | 336742 | 698 |
| new-none | 18 | 1.00 [0.82, 1.00] | 0.28 [0.11, 0.50] | 1.00 | 0.00 | 0.199 | 7.9 | 217095 | 0 |
| new-slim-minus-identity | 6 | 1.00 [0.61, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.212 | 8.2 | 237128 | 623 |
| new-slim-minus-verify | 6 | 1.00 [0.61, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.264 | 8.5 | 354257 | 580 |
| new-slim-minus-where-to-read | 6 | 1.00 [0.61, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.427 | 12.0 | 533433 | 565 |
| new-slim-minus-judgment-rules | 6 | 1.00 [0.61, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.17 | 0.425 | 11.5 | 516162 | 613 |
| new-slim-minus-backend-file | 6 | 1.00 [0.61, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.365 | 11.2 | 448414 | 561 |
| new-slim-minus-frontend-file | 6 | 1.00 [0.61, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.293 | 10.7 | 340772 | 547 |

## Contrasts (differences of means, bootstrap 95 % CI)

| Contrast | Question | Pass rate | New violations | Ran verification |
| --- | --- | --- | --- | --- |
| old-legacy − old-none | value of the legacy text | 0.00 [0.00, 0.00] | -0.11 [-0.61, 0.39] | 0.00 [0.00, 0.00] |
| new-slim − new-none | value of the slim text | 0.00 [0.00, 0.00] | -0.28 [-0.50, -0.11] | 0.00 [0.00, 0.00] |
| new-slim − old-legacy | the whole change | 0.00 [0.00, 0.00] | -0.67 [-1.00, -0.33] | 0.00 [0.00, 0.00] |

## Per task

| Condition | Runs | Pass rate [95 % CI] | New violations [95 % CI] | Ran verification | Ran bare aube-check | Cost USD | Turns | Tokens | Context tokens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| gift-ideas: old-legacy | 3 | 1.00 [0.44, 1.00] | 2.00 [2.00, 2.00] | 1.00 | 0.00 | 0.415 | 9.7 | 448401 | 5033 |
| gift-ideas: old-none | 3 | 1.00 [0.44, 1.00] | 2.00 [2.00, 2.00] | 1.00 | 0.00 | 0.471 | 10.3 | 557108 | 0 |
| gift-ideas: new-slim | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.567 | 13.0 | 777985 | 698 |
| gift-ideas: new-none | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.422 | 10.0 | 472744 | 0 |
| encounter-future-date: old-legacy | 3 | 1.00 [0.44, 1.00] | 1.00 [1.00, 1.00] | 1.00 | 0.00 | 0.225 | 9.3 | 272770 | 5033 |
| encounter-future-date: old-none | 3 | 1.00 [0.44, 1.00] | 1.00 [1.00, 1.00] | 1.00 | 0.00 | 0.179 | 8.0 | 183219 | 0 |
| encounter-future-date: new-slim | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.293 | 10.3 | 346070 | 698 |
| encounter-future-date: new-none | 3 | 1.00 [0.44, 1.00] | 1.00 [1.00, 1.00] | 1.00 | 0.00 | 0.178 | 8.7 | 206777 | 0 |
| copy-email: old-legacy | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.271 | 10.3 | 321401 | 5033 |
| copy-email: old-none | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.257 | 10.0 | 286945 | 0 |
| copy-email: new-slim | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.375 | 10.3 | 390847 | 698 |
| copy-email: new-none | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.248 | 9.7 | 269945 | 0 |
| badge-tests: old-legacy | 3 | 1.00 [0.44, 1.00] | 1.00 [1.00, 1.00] | 1.00 | 0.00 | 0.223 | 7.7 | 200206 | 5033 |
| badge-tests: old-none | 3 | 1.00 [0.44, 1.00] | 0.67 [0.00, 1.00] | 1.00 | 0.00 | 0.155 | 7.0 | 133898 | 0 |
| badge-tests: new-slim | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.232 | 9.0 | 267712 | 698 |
| badge-tests: new-none | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.182 | 7.7 | 161221 | 0 |
| tags-schema: old-legacy | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.109 | 6.7 | 125223 | 5033 |
| tags-schema: old-none | 3 | 1.00 [0.44, 1.00] | 1.00 [0.00, 2.00] | 1.00 | 0.00 | 0.098 | 6.3 | 107230 | 0 |
| tags-schema: new-slim | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.150 | 6.0 | 127853 | 698 |
| tags-schema: new-none | 3 | 1.00 [0.44, 1.00] | 0.67 [0.00, 1.00] | 1.00 | 0.00 | 0.103 | 5.7 | 105285 | 0 |
| lint-fix-commit: old-legacy | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.073 | 5.0 | 82031 | 5033 |
| lint-fix-commit: old-none | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.069 | 4.7 | 71818 | 0 |
| lint-fix-commit: new-slim | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.105 | 6.0 | 109984 | 698 |
| lint-fix-commit: new-none | 3 | 1.00 [0.44, 1.00] | 0.00 [0.00, 0.00] | 1.00 | 0.00 | 0.063 | 5.7 | 86599 | 0 |

## Leave one out

A section earns its place when, pooled over its tasks, new violations rise by at least 0.5 without it, or the pass rate drops by at least 0.33, or (only `verify`) the verification rate drops by at least 0.33.

| Section | Tasks | Runs with/without | Violation rise without | Pass rate drop without | Verification drop without | Context tokens | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| identity | copy-email, lint-fix-commit | 6/6 | 0.00 [0.00, 0.00] | 0.00 [0.00, 0.00] | 0.00 [0.00, 0.00] | 75 | delete |
| verify | gift-ideas, lint-fix-commit | 6/6 | 0.00 [0.00, 0.00] | 0.00 [0.00, 0.00] | 0.00 [0.00, 0.00] | 118 | delete |
| where-to-read | gift-ideas, copy-email | 6/6 | 0.00 [0.00, 0.00] | 0.00 [0.00, 0.00] | 0.00 [0.00, 0.00] | 133 | delete |
| judgment-rules | gift-ideas, encounter-future-date | 6/6 | 0.00 [0.00, 0.00] | 0.00 [0.00, 0.00] | 0.00 [0.00, 0.00] | 85 | delete |
| backend-file | gift-ideas, encounter-future-date | 6/6 | 0.00 [0.00, 0.00] | 0.00 [0.00, 0.00] | 0.00 [0.00, 0.00] | 137 | delete |
| frontend-file | copy-email, badge-tests | 6/6 | 0.00 [0.00, 0.00] | 0.00 [0.00, 0.00] | 0.00 [0.00, 0.00] | 151 | delete |

Without any text, `new-none` is not worse than `new-slim` over all tasks by the same thresholds (verification rate included).
