/**
 * The one sorting contract, the sibling of `pagination.ts`: what a sortable
 * list endpoint accepts and what it resolves that to.
 *
 * `sort_by` cannot be a single shared schema the way `page_size` is — the
 * sortable fields differ per endpoint, and they should: `/api/friends` has no
 * relevance to sort by. What *is* shared is everything around it — the
 * `sort_order` domain, the wire names, the resolved shape and the defaulting —
 * so the endpoint supplies only its own field domain and inherits the rest.
 */

import type { SortOrder } from './sort-order.js';

/** The raw, unparsed sorting half of a list query. */
export interface SortQuery<SortBy extends string> {
  sort_by?: SortBy;
  sort_order?: SortOrder;
}

/**
 * A resolved sort. Every sortable endpoint's options interface extends this
 * rather than re-declaring the pair, the same way `PaginationOptions` covers
 * paging.
 */
export interface SortOptions<SortBy extends string> {
  sortBy: SortBy;
  sortOrder: SortOrder;
}

/**
 * Normalize the sorting half of a list query.
 *
 * `defaultSortOrder` takes the resolved field, because the sensible direction
 * depends on it: relevance reads best-first (`desc`) while a name reads
 * A-to-Z (`asc`). An endpoint with one obvious direction passes a constant.
 */
export function parseSortQuery<SortBy extends string>(
  query: SortQuery<SortBy>,
  defaults: {
    sortBy: SortBy;
    sortOrder: SortOrder | ((sortBy: SortBy) => SortOrder);
  },
) {
  const sortBy = query.sort_by ?? defaults.sortBy;
  const fallbackOrder =
    typeof defaults.sortOrder === 'function' ? defaults.sortOrder(sortBy) : defaults.sortOrder;

  const options: SortOptions<SortBy> = {
    sortBy,
    sortOrder: query.sort_order ?? fallbackOrder,
  };
  return options;
}
