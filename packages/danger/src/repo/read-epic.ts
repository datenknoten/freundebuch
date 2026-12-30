import { readFileSync } from 'node:fs';
import { REPO_ROOT } from './repo-root';
import { requireField } from './require-field';
import { trackedFiles } from './tracked-files';

export const EPIC_FILES = trackedFiles('project-management/epics/epic-*.md');

export interface Epic {
  fileName: string;
  number: number;
  title: string;
  phase: string;
  priority: string;
  status: string;
}

/** The header of an epic document: `# Epic N: Title` and its bold fields. */
export function readEpic(path: string) {
  const content = readFileSync(`${REPO_ROOT}${path}`, 'utf-8');
  const [, number = '', title = ''] = /^# Epic (\d+): (.+)$/m.exec(content) ?? [];
  return {
    fileName: path.slice(path.lastIndexOf('/') + 1),
    number: Number(number),
    title,
    phase: requireField(path, content, /^\*\*Phase:\*\*(.+)$/m),
    priority: requireField(path, content, /^\*\*Priority:\*\*(.+)$/m),
    status: requireField(path, content, /^\*\*Status:\*\*(.+)$/m),
  } satisfies Epic;
}
