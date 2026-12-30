import type { TaskDefinition } from './task-definition.js';

export const copyEmail: TaskDefinition = {
  id: 'copy-email',
  prompt:
    'On the friend detail page, add a button to each email address that copies the address to the clipboard and shows a short confirmation.',
  workspace: 'apps/frontend',
  needsDatabase: false,
  acceptanceDest: 'apps/frontend/src/lib/components/friends/subresources/eval-copy-email.test.ts',
  sections: ['where-to-read', 'identity', 'frontend-file'],
};
