import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';

/**
 * The measured size of all tracked AGENTS.md files, rounded up to a multiple of 256. It is 0
 * because no text earned its place in `packages/agent-evals/results/2026-batch1/report.md`.
 */
export const AGENT_CONTEXT_BUDGET_BYTES = 0;

const AGENT_CONTEXT_FILE = /(^|\/)AGENTS\.md$|^\.omp\/RULES\.md$/;

/**
 * Relative to the working directory, like every rule. The helpers in `../repo` use
 * `import.meta`, and Danger loads the rules as CommonJS.
 */
function trackedContextFiles() {
  return execFileSync('git', ['ls-files', '--', ':(glob)**/AGENTS.md'], { encoding: 'utf-8' })
    .split('\n')
    .filter((path) => path !== '');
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
  for (const path of trackedContextFiles()) {
    bytes += statSync(path).size;
  }
  if (bytes > AGENT_CONTEXT_BUDGET_BYTES) {
    fail(
      `Agent context is ${bytes} bytes, over the budget of ${AGENT_CONTEXT_BUDGET_BYTES}. Measure the new text with \`aube --filter @freundebuch/agent-evals run eval -- run --plan core\` and raise the budget in the same MR.`,
    );
  }
}
