import type {
  FriendResponse,
  GlobalSearchResultResponse,
  MetInfoResponse,
} from '@freundebuch/shared/index.js';

/** Drops the bookkeeping timestamp of a friend detail; an agent never needs it. */
export function withoutCreatedAt<T extends { createdAt: string }>(entry: T) {
  const { createdAt: _createdAt, ...rest } = entry;
  return rest;
}

function withoutMetInfoTimestamps(metInfo: MetInfoResponse) {
  const { createdAt: _createdAt, updatedAt: _updatedAt, ...rest } = metInfo;
  return rest;
}

/** The friend as tools return it: no detail timestamps, no circle colors. */
export function toAgentFriend(friend: FriendResponse) {
  return {
    ...friend,
    phones: friend.phones.map(withoutCreatedAt),
    emails: friend.emails.map(withoutCreatedAt),
    addresses: friend.addresses.map(withoutCreatedAt),
    urls: friend.urls.map(withoutCreatedAt),
    professionalHistory: friend.professionalHistory.map(withoutCreatedAt),
    dates: friend.dates?.map(withoutCreatedAt),
    socialProfiles: friend.socialProfiles?.map(withoutCreatedAt),
    relationships: friend.relationships?.map(withoutCreatedAt),
    metInfo: friend.metInfo === undefined ? undefined : withoutMetInfoTimestamps(friend.metInfo),
    circles: friend.circles.map((circle) => ({ id: circle.id, name: circle.name })),
  };
}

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

/** The core fields save_friend can change; contact details stay with get_friend. */
export function toEditedFriend(friend: FriendResponse) {
  return {
    id: friend.id,
    displayName: friend.displayName,
    nickname: friend.nickname,
    namePrefix: friend.namePrefix,
    nameFirst: friend.nameFirst,
    nameMiddle: friend.nameMiddle,
    nameLast: friend.nameLast,
    nameSuffix: friend.nameSuffix,
    maidenName: friend.maidenName,
    interests: friend.interests,
    metInfo: friend.metInfo === undefined ? undefined : withoutMetInfoTimestamps(friend.metInfo),
    isFavorite: friend.isFavorite,
    archivedAt: friend.archivedAt,
    archiveReason: friend.archiveReason,
    isDeceased: friend.isDeceased,
    deceasedDate: friend.deceasedDate,
    deceasedDatePrecision: friend.deceasedDatePrecision,
    updatedAt: friend.updatedAt,
  };
}
