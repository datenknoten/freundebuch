import type { DeceasedDatePrecision } from './deceased-date-precision.js';

/** Cuts a date down to its precision so equal facts store as equal values. */
export function normalizeDeceasedDate(date: string, precision: DeceasedDatePrecision) {
  if (precision === 'month') {
    return `${date.slice(0, 7)}-01`;
  }
  if (precision === 'year') {
    return `${date.slice(0, 4)}-01-01`;
  }
  return date;
}
