import { type Traversal, type } from 'arktype';
import { IsoDateStringSchema } from '../dates/iso-date-string-schema.js';
import {
  type DeceasedDatePrecision,
  DeceasedDatePrecisionSchema,
} from './deceased-date-precision.js';

/** The latest calendar date anywhere on Earth right now (UTC+14). */
function latestDateOnEarth() {
  return new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const DeceasedFieldsSchema = type({
  date: IsoDateStringSchema.or('null'),
  date_precision: DeceasedDatePrecisionSchema.or('null'),
});

function checkDeceasedDate(d: typeof DeceasedFieldsSchema.infer, ctx: Traversal) {
  if ((d.date === null) !== (d.date_precision === null)) {
    return ctx.mustBe('a date of death given together with its precision');
  }
  if (
    d.date !== null &&
    d.date_precision !== null &&
    normalizeDeceasedDate(d.date, d.date_precision) > latestDateOnEarth()
  ) {
    return ctx.mustBe('a date of death that is not in the future');
  }
  return true;
}

/**
 * A deceased friend, optionally with a date of death. `date` and
 * `date_precision` are both set or both null; null means the date is unknown.
 * The date must not lie after today in the easternmost time zone.
 */
export const DeceasedInputSchema = DeceasedFieldsSchema.narrow(checkDeceasedDate);

export type DeceasedInput = typeof DeceasedInputSchema.infer;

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
