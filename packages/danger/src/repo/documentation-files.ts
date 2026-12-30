import { trackedFiles } from './tracked-files';

/** Generated, legal, vendored and planning documents, which hold no instructions to follow. */
const EXCLUDED = /^(CHANGELOG\.md|LICENSE\.md|apps\/sabredav\/vendor\/|project-management\/)/;

/** The hand-written Markdown documents of the repository. */
export function documentationFiles() {
  return trackedFiles('*.md').filter((path) => EXCLUDED.test(path) === false);
}
