import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INDEXES } from './doc-indexes';
import { EPIC_FILES, type Epic, readEpic } from './read-epic';
import { ADR_FILES } from './render-adr-index';
import { REPO_ROOT } from './repo-root';
import { withIndex } from './with-index';

function isMisnamed(epic: Epic) {
  const fromName = /^epic-\d+-([a-z]+)-/.exec(epic.fileName)?.[1];
  const fromStatus = epic.status.replace(/\*/g, '').split(' ')[0]?.toLowerCase();
  return fromName !== fromStatus;
}

describe('the generated indexes', () => {
  it.each(INDEXES)('$readme is up to date', ({ name, readme, render }) => {
    const current = readFileSync(`${REPO_ROOT}${readme}`, 'utf-8');

    // Run `aube --filter @freundebuch/danger run docs:indexes` when this fails.
    expect(current).toBe(withIndex(current, name, render()));
  });

  it('numbers the decisions without a gap', () => {
    const numbers = ADR_FILES.map((path) => Number(path.split('/').at(-1)?.slice(0, 4)));

    expect(numbers).toEqual(numbers.map((_, index) => index + 1));
  });

  it('names each epic file after its status', () => {
    const mismatches = EPIC_FILES.map(readEpic)
      .filter(isMisnamed)
      .map((epic) => `${epic.fileName}: ${epic.status}`);

    expect(mismatches).toEqual([]);
  });
});
