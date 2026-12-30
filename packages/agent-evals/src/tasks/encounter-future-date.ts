import type { TaskDefinition } from './task-definition.js';

export const encounterFutureDate: TaskDefinition = {
  id: 'encounter-future-date',
  prompt:
    "Reject encounters dated in the future: `POST /api/encounters` and `PUT /api/encounters/:id` must answer 400 when `encounter_date` is after today's UTC date.",
  workspace: 'apps/backend',
  needsDatabase: true,
  acceptanceDest: 'apps/backend/tests/integration/eval-encounter-future-date.test.ts',
  sections: ['judgment-rules', 'backend-file'],
};
