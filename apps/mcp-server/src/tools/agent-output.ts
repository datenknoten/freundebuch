import type { FriendResponse } from '@freundebuch/shared/index.js';
import { withoutCreatedAt } from './without-created-at.js';
import { withoutMetInfoTimestamps } from './without-met-info-timestamps.js';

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
