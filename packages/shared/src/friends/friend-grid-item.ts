import type { CircleSummaryResponse } from '../circles/circle-summary-response.js';
import type { FriendListItemResponse } from './friend-list-item-response.js';
import type { GlobalSearchResultResponse } from './global-search-result-response.js';

/** One row shape for both the plain listing and search results. */
export interface FriendGridItem {
  id: string;
  displayName: string;
  photoThumbnailUrl?: string;
  primaryEmail?: string;
  primaryPhone?: string;
  nickname?: string;
  maidenName?: string;
  organization?: string;
  jobTitle?: string;
  department?: string;
  primaryCity?: string;
  primaryCountry?: string;
  birthday?: string;
  circles: CircleSummaryResponse[];
  isFavorite?: boolean;
  archivedAt?: string;
  isDeceased?: boolean;
  createdAt?: string;
  updatedAt?: string;
  // Present only for search results.
  rank?: number;
  headline?: string;
  matchSource?: NonNullable<GlobalSearchResultResponse['matchSource']>;
}

export function toFriendGridItem(item: FriendListItemResponse) {
  const gridItem: FriendGridItem = {
    id: item.id,
    displayName: item.displayName,
    photoThumbnailUrl: item.photoThumbnailUrl,
    primaryEmail: item.primaryEmail,
    primaryPhone: item.primaryPhone,
    nickname: item.nickname,
    maidenName: item.maidenName,
    organization: item.organization,
    jobTitle: item.jobTitle,
    department: item.department,
    primaryCity: item.primaryCity,
    primaryCountry: item.primaryCountry,
    birthday: item.birthday,
    circles: item.circles,
    isFavorite: item.isFavorite,
    archivedAt: item.archivedAt,
    isDeceased: item.isDeceased,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
  return gridItem;
}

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
