import { estimateTokens } from './estimate-tokens.js';
import { listAgentFiles } from './list-agent-files.js';
import { REPO_ROOT } from './repo-root.js';
import { runChecked } from './run-checked.js';
import { splitRootSections } from './sections.js';

/** Estimated tokens per root section and per workspace AGENTS.md of one commit. */
export async function countContextTokens(sha: string) {
  const rows: { part: string; tokens: number }[] = [];
  for (const path of await listAgentFiles(sha)) {
    const text = await runChecked('git', ['show', `${sha}:${path}`], { cwd: REPO_ROOT });
    if (path === 'AGENTS.md') {
      rows.push(
        ...splitRootSections(text).map((section) => ({
          part: `${path} ${section.heading === '' ? '(preamble)' : `## ${section.heading}`}`,
          tokens: estimateTokens(section.text),
        })),
      );
    } else {
      rows.push({ part: path, tokens: estimateTokens(text) });
    }
  }
  return rows;
}
