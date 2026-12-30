import { badgeTests } from './badge-tests.js';
import { copyEmail } from './copy-email.js';
import { encounterFutureDate } from './encounter-future-date.js';
import { giftIdeas } from './gift-ideas.js';
import { lintFixCommit } from './lint-fix-commit.js';
import { tagsSchema } from './tags-schema.js';
import type { TaskDefinition } from './task-definition.js';

export const TASKS: readonly TaskDefinition[] = [
  giftIdeas,
  encounterFutureDate,
  copyEmail,
  badgeTests,
  tagsSchema,
  lintFixCommit,
];
