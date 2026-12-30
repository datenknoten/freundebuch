import { describe, expect, it } from 'vitest';
import { buildPlan } from './plan.js';
import { TASKS } from './tasks/all-tasks.js';

function planOf(kind: 'core' | 'loo', seed = 1) {
  return buildPlan({ kinds: [kind], tasks: TASKS, reps: 3, seed });
}

describe('buildPlan', () => {
  it('has 72 core runs and 36 leave-one-out runs with unique ids', () => {
    const core = planOf('core');
    const loo = planOf('loo');

    expect(core).toHaveLength(72);
    expect(loo).toHaveLength(36);
    expect(new Set([...core, ...loo].map((run) => run.runId)).size).toBe(108);
  });

  it('keeps the order for a seed, so that a resumed batch matches', () => {
    const ids = planOf('core').map((run) => run.runId);

    expect(planOf('core').map((run) => run.runId)).toEqual(ids);
    expect(planOf('core', 2).map((run) => run.runId)).not.toEqual(ids);
  });
});
