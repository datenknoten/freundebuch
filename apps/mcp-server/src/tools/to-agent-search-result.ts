import type { GlobalSearchResultResponse } from '@freundebuch/shared/index.js';

/** A find_friends entry: no thumbnail, rank or circle colors, and no empty match fields. */
export function toAgentSearchResult(entry: GlobalSearchResultResponse) {
  const {
    photoThumbnailUrl: _photoThumbnailUrl,
    rank: _rank,
    headline,
    matchSource,
    circles,
    ...rest
  } = entry;
  return {
    ...rest,
    ...(headline === null ? {} : { headline }),
    ...(matchSource === null ? {} : { matchSource }),
    circles: circles.map((circle) => ({ id: circle.id, name: circle.name })),
  };
}
