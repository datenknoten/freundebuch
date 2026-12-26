import { getCurrentLanguage } from '$lib/i18n/i18n.js';
import { type DeceasedDatePrecision, type FriendResponse, normalizeDeceasedDate } from '$shared';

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

function parseYear(year: string) {
  // A number input can hand back a number or null at runtime despite the type.
  const value = Number(year);
  return Number.isInteger(value) === true && value >= 1 && value <= 9999 ? value : undefined;
}

/** Wire value for a deceased friend, or undefined when the fields don't form a valid date. */
export function toDeceasedInput(fields: DeceasedFormFields) {
  type Result = { date: string | null; datePrecision: DeceasedDatePrecision | null };

  if (fields.precision === 'unknown') {
    const result: Result = { date: null, datePrecision: null };
    return result;
  }

  if (fields.precision === 'day') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(fields.day) === false) {
      return undefined;
    }
    const result: Result = { date: fields.day, datePrecision: 'day' };
    return result;
  }

  const year = parseYear(fields.year);
  if (year === undefined) {
    return undefined;
  }
  const yyyy = String(year).padStart(4, '0');

  if (fields.precision === 'month') {
    const month = Number(fields.month);
    if (fields.month === '' || Number.isInteger(month) === false || month < 1 || month > 12) {
      return undefined;
    }
    const mm = String(month).padStart(2, '0');
    const result: Result = {
      date: normalizeDeceasedDate(`${yyyy}-${mm}-01`, 'month'),
      datePrecision: 'month',
    };
    return result;
  }

  const result: Result = {
    date: normalizeDeceasedDate(`${yyyy}-01-01`, 'year'),
    datePrecision: 'year',
  };
  return result;
}

/** Today in the browser's time zone as YYYY-MM-DD. */
export function localToday() {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${mm}-${dd}`;
}

/** True when a wire value from toDeceasedInput lies after `today` (YYYY-MM-DD). */
export function isDeceasedDateInFuture(input: { date: string | null }, today: string) {
  return input.date !== null && input.date > today;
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
