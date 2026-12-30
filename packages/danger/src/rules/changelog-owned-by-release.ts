/** semantic-release writes the changelog from the commits; hand edits are lost or duplicated. */
export function changelogOwnedByRelease() {
  if (danger.git.modified_files.includes('CHANGELOG.md') === true) {
    fail('CHANGELOG.md is written by semantic-release; revert the hand edit.');
  }
}
