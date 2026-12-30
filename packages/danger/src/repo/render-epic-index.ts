import { EPIC_FILES, type Epic, readEpic } from './read-epic';

function renderRow(epic: Epic) {
  return `| [Epic ${epic.number}](${epic.fileName}) | ${epic.title} | ${epic.phase} | ${epic.priority} | ${epic.status} |`;
}

/** The table of project-management/epics/README.md, ordered by epic number. */
export function renderEpicIndex() {
  const epics = EPIC_FILES.map(readEpic);
  epics.sort((left, right) => left.number - right.number);
  return [
    '| Epic | Title | Phase | Priority | Status |',
    '|------|-------|-------|----------|--------|',
    ...epics.map(renderRow),
  ].join('\n');
}
