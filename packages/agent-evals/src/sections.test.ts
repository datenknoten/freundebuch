import { describe, expect, it } from 'vitest';
import { removeSection } from './remove-section.js';
import { splitRootSections } from './sections.js';

const ROOT = `# Freundebuch

Intro.

## Verify

Run the checks.

## Where to read

| table |

## Judgment rules

- Confirm.

## GitLab

Use glab.
`;

function contentWithout(id: Parameters<typeof removeSection>[0]) {
  return removeSection(id, ROOT)[0]?.content;
}

describe('splitRootSections', () => {
  it('splits at the second-level headings and loses no text', () => {
    const sections = splitRootSections(ROOT);

    expect(sections.map((section) => section.heading)).toEqual([
      '',
      'Verify',
      'Where to read',
      'Judgment rules',
      'GitLab',
    ]);
    expect(sections.map((section) => section.text).join('')).toBe(ROOT);
  });
});

describe('removeSection', () => {
  it('takes exactly one heading out of the root file', () => {
    expect(contentWithout('verify')).toBe(ROOT.replace('## Verify\n\nRun the checks.\n\n', ''));
  });

  it('takes the preamble and GitLab out together as the identity', () => {
    expect(contentWithout('identity')).toBe(
      ROOT.slice(ROOT.indexOf('## Verify'), ROOT.indexOf('## GitLab')),
    );
  });

  it('deletes the workspace file of a workspace section', () => {
    expect(removeSection('backend-file', ROOT)).toEqual([{ path: 'apps/backend/AGENTS.md' }]);
  });

  it('refuses a root file without the heading, instead of ablating nothing', () => {
    expect(() => removeSection('verify', '# Freundebuch\n')).toThrow('no section "Verify"');
  });
});
