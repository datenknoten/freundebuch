import { type DeceasedDatePrecision, normalizeDeceasedDate } from '$shared';
import type { DeceasedFormFields } from './deceased-date.js';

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
