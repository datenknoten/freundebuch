import type { FriendGridItem } from './friend-grid-item.js';
import type { GlobalSearchResultResponse } from './global-search-result-response.js';

export function searchResultToFriendGridItem(result: GlobalSearchResultResponse) {
  const gridItem: FriendGridItem = {
    id: result.id,
    displayName: result.displayName,
    photoThumbnailUrl: result.photoThumbnailUrl,
    primaryEmail: result.primaryEmail,
    primaryPhone: result.primaryPhone,
    organization: result.organization,
    jobTitle: result.jobTitle,
    circles: result.circles,
    isDeceased: result.isDeceased,
    rank: result.rank,
    headline: result.headline ?? undefined,
    matchSource: result.matchSource ?? undefined,
  };
  return gridItem;
}
