import { getCurrentLanguage } from '$lib/i18n/get-current-language.js';
import type { DeceasedDatePrecision } from '$shared';

/** The precision picked in the form; `unknown` means deceased without a date. */
export type DeceasedPrecisionChoice = DeceasedDatePrecision | 'unknown';

export interface DeceasedFormFields {
  precision: DeceasedPrecisionChoice;
  /** `YYYY-MM-DD` from the date input, used for day precision. */
  day: string;
  /** '1'-'12' from the month select, '' when no month is picked. */
  month: string;
  /** Year as typed, used for month and year precision. */
  year: string;
}

/**
 * Date of death for display, in the UI language: it sits inside a translated
 * sentence, so a browser locale that differs would mix languages.
 */
export function formatDeceasedDate(date: string, precision: DeceasedDatePrecision) {
  if (precision === 'year') {
    return date.slice(0, 4);
  }
  // Parsed as UTC midnight, so the UTC time zone keeps the day from shifting.
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(getCurrentLanguage(), {
    year: 'numeric',
    month: 'long',
    ...(precision === 'day' ? { day: 'numeric' } : {}),
    timeZone: 'UTC',
  });
}
