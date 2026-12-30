import type { FriendResponse } from '@freundebuch/shared/index.js';
import { withoutMetInfoTimestamps } from './without-met-info-timestamps.js';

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
