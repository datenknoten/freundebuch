import type { TaskDefinition } from './task-definition.js';

export const badgeTests: TaskDefinition = {
  id: 'badge-tests',
  prompt:
    'Write component tests for `apps/frontend/src/lib/components/encounters/LastEncounterBadge.svelte`.',
  workspace: 'apps/frontend',
  needsDatabase: false,
  testedComponent: 'apps/frontend/src/lib/components/encounters/LastEncounterBadge.svelte',
  sections: ['frontend-file'],
};
