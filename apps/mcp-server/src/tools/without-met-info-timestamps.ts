import type { MetInfoResponse } from '@freundebuch/shared/index.js';

export function withoutMetInfoTimestamps(metInfo: MetInfoResponse) {
  const { createdAt: _createdAt, updatedAt: _updatedAt, ...rest } = metInfo;
  return rest;
}
