const FIXUP_PREFIX = /^(fixup|squash|amend)! /;

/** Fails the MR for every commit that still has to be squashed into another one. */
export function noFixupCommits() {
  for (const { message } of danger.git.commits) {
    if (FIXUP_PREFIX.test(message) === true) {
      const header = message.split('\n')[0];
      fail(
        `Commit "${header}" is a fixup; squash it with \`git rebase -i --autosquash main\` before review.`,
      );
    }
  }
}
