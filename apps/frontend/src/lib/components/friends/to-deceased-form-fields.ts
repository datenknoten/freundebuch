import type { FriendResponse } from '$shared';
import type { DeceasedFormFields, DeceasedPrecisionChoice } from './deceased-date.js';

/** Form state from a saved friend; day/month/year prefilled from deceasedDate per precision. */
export function toDeceasedFormFields(friend: FriendResponse | undefined) {
  const date = friend?.deceasedDate ?? '';
  const precision: DeceasedPrecisionChoice = friend?.deceasedDatePrecision ?? 'unknown';
  const fields: DeceasedFormFields = {
    precision,
    day: precision === 'day' ? date : '',
    month: precision === 'month' ? String(Number(date.slice(5, 7))) : '',
    year: precision === 'month' || precision === 'year' ? date.slice(0, 4) : '',
  };
  return fields;
}
