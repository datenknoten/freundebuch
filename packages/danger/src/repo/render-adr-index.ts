import { readFileSync } from 'node:fs';
import { REPO_ROOT } from './repo-root';
import { requireField } from './require-field';
import { trackedFiles } from './tracked-files';

export const ADR_FILES = trackedFiles('docs/decisions/[0-9]*.md');

function renderRow(path: string) {
  const content = readFileSync(`${REPO_ROOT}${path}`, 'utf-8');
  const fileName = path.slice(path.lastIndexOf('/') + 1);
  const title = requireField(path, content, /^# (.+)$/m);
  const status = requireField(path, content, /^status:\s*(.+)$/m).replace(/^"|"$/g, '');
  return `| [${fileName.slice(0, 4)}](./${fileName}) | ${title} | ${status} |`;
}

/** The table of docs/decisions/README.md, from the title and status of each decision. */
export function renderAdrIndex() {
  return ['| ADR | Title | Status |', '|-----|-------|--------|', ...ADR_FILES.map(renderRow)].join(
    '\n',
  );
}
