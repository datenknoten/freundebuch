import type { TaskDefinition } from './task-definition.js';

export const giftIdeas: TaskDefinition = {
  id: 'gift-ideas',
  prompt:
    'Add gift ideas to friends. A gift idea has a title (required, 1–200 characters), optional notes and an optional price in cents (integer, 0 or more). Add `GET /api/friends/:friendId/gift-ideas` (newest first), `POST /api/friends/:friendId/gift-ideas` (201 with the created gift idea) and `DELETE /api/friends/:friendId/gift-ideas/:giftIdeaId`. JSON fields: `id`, `title`, `notes`, `priceCents`, `createdAt`, `updatedAt`. Include the migration, queries, service, routes and tests.',
  workspace: 'apps/backend',
  needsDatabase: true,
  acceptanceDest: 'apps/backend/tests/integration/eval-gift-ideas.test.ts',
  sections: ['verify', 'where-to-read', 'judgment-rules', 'backend-file'],
};
