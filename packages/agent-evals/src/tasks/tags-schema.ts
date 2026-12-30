import type { TaskDefinition } from './task-definition.js';

export const tagsSchema: TaskDefinition = {
  id: 'tags-schema',
  prompt:
    'In packages/shared, add the request schema and type for a new endpoint `PUT /api/friends/:id/tags`. The body is `{ tags: string[] }`: 0 to 20 tags, each 1–40 characters after trimming, no case-insensitive duplicates. Only change packages/shared.',
  workspace: 'packages/shared',
  needsDatabase: false,
  acceptanceDest: 'packages/shared/src/eval-tags.test.ts',
  sections: [],
};
