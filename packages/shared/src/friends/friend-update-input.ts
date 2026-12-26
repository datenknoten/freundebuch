import { type } from 'arktype';
import { DeceasedInputSchema } from './deceased-input.js';

export const FriendUpdateInputSchema = type({
  'display_name?': 'string > 0',
  'nickname?': 'string | null',
  'name_prefix?': 'string | null',
  'name_first?': 'string | null',
  'name_middle?': 'string | null',
  'name_last?': 'string | null',
  'name_suffix?': 'string | null',
  'maiden_name?': 'string | null',
  // Personal interests, not employment-related.
  'interests?': 'string | null',
  // Absent: untouched. null: not deceased. Object: deceased, date optional.
  'deceased?': DeceasedInputSchema.or('null'),
});

export type FriendUpdateInput = typeof FriendUpdateInputSchema.infer;
