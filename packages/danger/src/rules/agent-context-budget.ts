import { statSync } from 'node:fs';
import { REPO_ROOT } from '../repo/repo-root';
import { trackedFiles } from '../repo/tracked-files';

/**
 * The measured size of all tracked AGENTS.md files, rounded up to a multiple of 256. It is 0
 * because no text earned its place in `packages/agent-evals/results/2026-batch1/report.md`.
 */
export const AGENT_CONTEXT_BUDGET_BYTES = 0;

const AGENT_CONTEXT_FILE = /(^|\/)AGENTS\.md$|^\.omp\/RULES\.md$/;

function sizeOf(path: string) {
  return statSync(`${REPO_ROOT}${path}`).size;
}

/**
 * Fails an MR that grows the agent context past its budget. Text that an agent loads in every
 * session must first show in the eval that it is worth its tokens.
 */
export function agentContextBudget() {
  const changed = [...danger.git.created_files, ...danger.git.modified_files];
  if (changed.some((path) => AGENT_CONTEXT_FILE.test(path) === true) === false) {
    return;
  }
  let bytes = 0;
  for (const path of trackedFiles(':(glob)**/AGENTS.md')) {
    bytes += sizeOf(path);
  }
  if (bytes > AGENT_CONTEXT_BUDGET_BYTES) {
    fail(
      `Agent context is ${bytes} bytes, over the budget of ${AGENT_CONTEXT_BUDGET_BYTES}. Measure the new text with \`aube --filter @freundebuch/agent-evals run eval -- run --plan core\` and raise the budget in the same MR.`,
    );
  }
}
