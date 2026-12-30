import { ABLATION_PREFIX, BASE_CONDITIONS, type ConditionId } from './conditions.js';
import { mulberry32 } from './mulberry32.js';
import { SECTIONS } from './sections.js';
import type { TaskDefinition } from './tasks/task-definition.js';

export const PLAN_KINDS = ['core', 'loo'] as const;

export type PlanKind = (typeof PLAN_KINDS)[number];

export interface PlannedRun {
  runId: string;
  condition: ConditionId;
  task: TaskDefinition;
  rep: number;
}

export interface BuildPlanOptions {
  kinds: readonly PlanKind[];
  tasks: readonly TaskDefinition[];
  reps: number;
  seed: number;
}

/**
 * `core`: every base condition on every task. `loo`: each section left out, on the tasks
 * mapped to it. Both repeated and shuffled with the seed.
 */
export function buildPlan(options: BuildPlanOptions) {
  const { kinds, tasks, reps, seed } = options;
  const cells: { condition: ConditionId; task: TaskDefinition }[] = [];
  if (kinds.includes('core') === true) {
    for (const condition of BASE_CONDITIONS) {
      cells.push(...tasks.map((task) => ({ condition, task })));
    }
  }
  if (kinds.includes('loo') === true) {
    for (const section of SECTIONS) {
      const condition = `${ABLATION_PREFIX}${section}` as const;
      const mapped = tasks.filter((task) => task.sections.includes(section));
      cells.push(...mapped.map((task) => ({ condition, task })));
    }
  }
  function repeat({ condition, task }: (typeof cells)[number]) {
    const repetitions: PlannedRun[] = [];
    for (let rep = 1; rep <= reps; rep += 1) {
      repetitions.push({ runId: `${condition}--${task.id}--${rep}`, condition, task, rep });
    }
    return repetitions;
  }
  const runs = cells.flatMap(repeat);

  const random = mulberry32(seed);
  for (let last = runs.length - 1; last > 0; last -= 1) {
    const other = Math.floor(random() * (last + 1));
    const [first, second] = [runs[last], runs[other]];
    if (first !== undefined && second !== undefined) {
      runs[last] = second;
      runs[other] = first;
    }
  }
  return runs;
}
