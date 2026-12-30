import { SortOrderSchema } from './sort-order.js';

/**
 * The sorting half of a list query, for an endpoint whose sortable fields are
 * described by `sortBy`. Merge it into the endpoint's schema:
 *
 * ```ts
 * export const FriendListQuerySchema = PaginationQuerySchema.merge(
 *   sortQueryFields(FriendSortBySchema),
 * );
 * ```
 *
 * A factory rather than a constant because only `sort_order` is common; going
 * through it is what keeps the wire names identical across endpoints, which
 * `sortBy`/`sortOrder` were not — they were camelCase while every filter
 * beside them (`type_id`, `from_date`, `include_deleted`) was snake_case.
 */
export function sortQueryFields<SortBy>(sortBy: SortBy) {
  return {
    'sort_by?': sortBy,
    'sort_order?': SortOrderSchema,
  } as const;
}
