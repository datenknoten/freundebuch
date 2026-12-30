const NEEDS_RATIONALE = /^(feat|fix|refactor|perf)(\([^)]*\))?!?:/;

/** A git trailer such as `Co-authored-by:`; `BREAKING CHANGE:` has a space and counts as body. */
const TRAILER = /^[A-Za-z][A-Za-z0-9-]*: /;

function hasBody(message: string) {
  return message
    .split('\n')
    .slice(1)
    .some((line) => line.trim() !== '' && TRAILER.test(line) === false);
}

/** Warns when a behaviour-changing commit does not say why. */
export function commitBodyRationale() {
  for (const { message } of danger.git.commits) {
    if (NEEDS_RATIONALE.test(message) === true && hasBody(message) === false) {
      const header = message.split('\n')[0];
      warn(`Commit "${header}" has no body; say why the change is needed.`);
    }
  }
}
