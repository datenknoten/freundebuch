/**
 * The ADR and epic indexes, rendered from the documents themselves.
 * `aube --filter @freundebuch/danger run docs:indexes` writes them.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderAdrIndex } from './render-adr-index';
import { renderEpicIndex } from './render-epic-index';
import { REPO_ROOT } from './repo-root';
import { withIndex } from './with-index';

export const INDEXES = [
  { name: 'adr-index', readme: 'docs/decisions/README.md', render: renderAdrIndex },
  { name: 'epic-index', readme: 'project-management/epics/README.md', render: renderEpicIndex },
] as const;

function main() {
  for (const { name, readme, render } of INDEXES) {
    const path = `${REPO_ROOT}${readme}`;
    writeFileSync(path, withIndex(readFileSync(path, 'utf-8'), name, render()));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
