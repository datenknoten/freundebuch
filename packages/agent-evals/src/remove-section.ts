import { UnknownSectionError } from './errors/unknown-section.error.js';
import type { FileEdit } from './file-edit.js';
import { type SectionId, splitRootSections } from './sections.js';

/** The headings of the root AGENTS.md that each root section covers; `''` is the preamble. */
const ROOT_HEADINGS = {
  identity: ['', 'GitLab'],
  verify: ['Verify'],
  'where-to-read': ['Where to read'],
  'judgment-rules': ['Judgment rules'],
} as const;

const WORKSPACE_FILES = {
  'backend-file': 'apps/backend/AGENTS.md',
  'frontend-file': 'apps/frontend/AGENTS.md',
} as const;

/**
 * The file edits that take one section out of the agent context.
 *
 * @throws {UnknownSectionError} when the root file lacks a heading of the section.
 */
export function removeSection(id: SectionId, rootMarkdown: string) {
  if (id === 'backend-file' || id === 'frontend-file') {
    const removal: FileEdit[] = [{ path: WORKSPACE_FILES[id] }];
    return removal;
  }
  const sections = splitRootSections(rootMarkdown);
  const removed: readonly string[] = ROOT_HEADINGS[id];
  for (const heading of removed) {
    if (sections.some((section) => section.heading === heading) === false) {
      throw new UnknownSectionError(heading);
    }
  }
  const content = sections
    .filter((section) => removed.includes(section.heading) === false)
    .map((section) => section.text)
    .join('');
  const rewrite: FileEdit[] = [{ path: 'AGENTS.md', content }];
  return rewrite;
}
