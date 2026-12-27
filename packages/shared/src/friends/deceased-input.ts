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

export interface DeceasedRuleInput {
  date: string | null;
  datePrecision: DeceasedDatePrecision | null;
}

export type DeceasedProblem = 'unpaired_precision' | 'future_date';

const DECEASED_MESSAGES = {
  unpaired_precision: 'a date of death given together with its precision',
  future_date: 'a date of death that is not in the future',
} as const satisfies Record<DeceasedProblem, string>;

/**
 * Returns the rule a date of death breaks, or `undefined` when it holds. Each
 * boundary maps the code to messages with its own field names.
 */
export function findDeceasedProblem(deceased: DeceasedRuleInput) {
  if ((deceased.date === null) !== (deceased.datePrecision === null)) {
    return 'unpaired_precision';
  }
  if (
    deceased.date !== null &&
    deceased.datePrecision !== null &&
    normalizeDeceasedDate(deceased.date, deceased.datePrecision) > latestDateOnEarth()
  ) {
    return 'future_date';
  }
  return undefined;
}

function checkDeceasedDate(d: typeof DeceasedFieldsSchema.infer, ctx: Traversal) {
  const problem = findDeceasedProblem({ date: d.date, datePrecision: d.date_precision });
  if (problem !== undefined) {
    return ctx.mustBe(DECEASED_MESSAGES[problem]);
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
