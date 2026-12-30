const SKIP_MARKER = /\[(skip ci|ci skip|no ci|skip pipeline|pipeline skip)\]/i;

/** GitLab reads these markers from the whole message; only the release commit may cancel CI. */
export function skipCiMarker() {
  for (const { message } of danger.git.commits) {
    if (message.startsWith('chore(release):') === true || SKIP_MARKER.test(message) === false) {
      continue;
    }
    const header = message.split('\n')[0];
    fail(
      `Commit "${header}" contains a CI skip marker, which cancels the pipeline. Name it without brackets.`,
    );
  }
}
