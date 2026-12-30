import { existsSync } from 'node:fs';
import { REPO_ROOT } from './repo-root';
import { trackedFiles } from './tracked-files';

/** Generated, legal, vendored and planning documents, which hold no instructions to follow. */
const EXCLUDED = /^(CHANGELOG\.md|LICENSE\.md|apps\/sabredav\/vendor\/|project-management\/)/;

/** The hand-written Markdown documents of the repository. */
export function documentationFiles() {
  // A document deleted in the working tree is still in the index until the commit.
  return trackedFiles('*.md').filter(
    (path) => EXCLUDED.test(path) === false && existsSync(`${REPO_ROOT}${path}`) === true,
  );
}
