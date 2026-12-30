import { type Traversal, type } from 'arktype';
import { IsoDateStringSchema } from '../dates/iso-date-string-schema.js';
import { DeceasedDatePrecisionSchema } from './deceased-date-precision.js';
import { type DeceasedProblem, findDeceasedProblem } from './find-deceased-problem.js';

const DeceasedFieldsSchema = type({
  date: IsoDateStringSchema.or('null'),
  date_precision: DeceasedDatePrecisionSchema.or('null'),
});

const DECEASED_MESSAGES = {
  unpaired_precision: 'a date of death given together with its precision',
  future_date: 'a date of death that is not in the future',
} as const satisfies Record<DeceasedProblem, string>;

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
