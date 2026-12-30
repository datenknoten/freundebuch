import { formatUtcDate } from '../dates/format-utc-date.js';
import type { DeceasedDatePrecision } from './deceased-date-precision.js';
import { normalizeDeceasedDate } from './normalize-deceased-date.js';

/** The latest calendar date anywhere on Earth right now (UTC+14). */
function latestDateOnEarth() {
  return formatUtcDate(new Date(Date.now() + 14 * 60 * 60 * 1000));
}

export interface DeceasedRuleInput {
  date: string | null;
  datePrecision: DeceasedDatePrecision | null;
}

export type DeceasedProblem = 'unpaired_precision' | 'future_date';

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
