import { listAgentFiles } from './list-agent-files.js';
import { removeSection } from './remove-section.js';
import { REPO_ROOT } from './repo-root.js';
import { runChecked } from './run-checked.js';
import { SECTIONS } from './sections.js';

/** `old` is the tree before the rewrite of the prose, `new` the tree after it. */
export const BASE_CONDITIONS = ['old-legacy', 'old-none', 'new-slim', 'new-none'] as const;

export const ABLATION_PREFIX = 'new-slim-minus-';

export const CONDITIONS = [
  ...BASE_CONDITIONS,
  ...SECTIONS.map((section) => `${ABLATION_PREFIX}${section}` as const),
] as const;

export type ConditionId = (typeof CONDITIONS)[number];

export interface Refs {
  oldSha: string;
  newSha: string;
}

/** The commit that a condition starts from and the edits of its agent context. */
export async function buildCondition(id: ConditionId, refs: Refs) {
  const sha = id.startsWith('old-') === true ? refs.oldSha : refs.newSha;
  const section = SECTIONS.find((candidate) => id === `${ABLATION_PREFIX}${candidate}`);
  if (section !== undefined) {
    const root = await runChecked('git', ['show', `${sha}:AGENTS.md`], { cwd: REPO_ROOT });
    return { sha, edits: removeSection(section, root) };
  }
  if (id.endsWith('-none') === false) {
    return { sha, edits: [] };
  }
  const files = await listAgentFiles(sha);
  return { sha, edits: files.map((path) => ({ path })) };
}
