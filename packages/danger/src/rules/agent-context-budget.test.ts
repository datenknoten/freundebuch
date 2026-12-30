import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AGENT_CONTEXT_BUDGET_BYTES, agentContextBudget } from './agent-context-budget';

const sizes = vi.hoisted(() => new Map<string, number>());

vi.mock('../repo/tracked-files', function mockTrackedFiles() {
  function trackedFiles() {
    return [...sizes.keys()];
  }
  return { trackedFiles };
});
vi.mock('node:fs', function mockFs() {
  function statSync(path: string) {
    return { size: sizes.get(path.slice(path.indexOf('apps/'))) };
  }
  return { statSync };
});

const fail = vi.fn();

function runWith(modifiedFiles: string[], appBytes: number) {
  sizes.set('apps/backend/AGENTS.md', appBytes);
  vi.stubGlobal('danger', { git: { created_files: [], modified_files: modifiedFiles } });
  agentContextBudget();
}

describe('agentContextBudget', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sizes.clear();
    vi.stubGlobal('fail', fail);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fails when a changed context file pushes the sum over the budget', () => {
    runWith(['apps/backend/AGENTS.md'], AGENT_CONTEXT_BUDGET_BYTES + 1);

    expect(fail).toHaveBeenCalledOnce();
    expect(fail.mock.calls[0]?.[0]).toContain(`${AGENT_CONTEXT_BUDGET_BYTES + 1} bytes`);
  });

  it('accepts a sum at the budget', () => {
    runWith(['.omp/RULES.md'], AGENT_CONTEXT_BUDGET_BYTES);

    expect(fail).not.toHaveBeenCalled();
  });

  it('ignores an over-budget context when the MR touches no context file', () => {
    runWith(['docs/AGENTS.md.bak', 'README.md'], AGENT_CONTEXT_BUDGET_BYTES + 1);

    expect(fail).not.toHaveBeenCalled();
  });
});
