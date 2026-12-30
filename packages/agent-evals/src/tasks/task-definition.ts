import type { GradeContext } from '../graders/grade-context.js';
import type { SectionId } from '../sections.js';

export interface TaskDefinition {
  id: string;
  prompt: string;
  workspace: 'apps/backend' | 'apps/frontend' | 'packages/shared';
  needsDatabase: boolean;
  /** Prepares the clone before the run. */
  setup?: (cloneDir: string) => Promise<void>;
  /** Where the hidden `tasks/<id>/acceptance.test.ts` goes. */
  acceptanceDest?: string;
  /** Without a hidden test: the component that the agent's own tests have to cover. */
  testedComponent?: string;
  /** Checks beyond the test run. */
  verify?: (context: GradeContext) => Promise<boolean>;
  /** The sections whose ablation this task measures. */
  sections: readonly SectionId[];
}
