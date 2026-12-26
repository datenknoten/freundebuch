import { type } from 'arktype';

/**
 * Date validation shared by every schema that feeds a Postgres `date` column.
 *
 * Keeping one definition matters because the failure mode of getting it wrong is
 * invisible at the boundary: a value the schema lets through (`''` was the classic
 * one) arrives at the query as an invalid date literal, so the request fails with a
 * 500 instead of the 400 the caller earned.
 */

// The calendar rules live in one regex, not in a .narrow predicate: the MCP
// server publishes these schemas as JSON Schema, and ArkType cannot convert a
// predicate, so tools/list would fail.

/** 0001-9999; Postgres has no year 0. */
const YEAR = String.raw`(?:\d{3}[1-9]|\d{2}[1-9]\d|\d[1-9]\d{2}|[1-9]\d{3})`;
/** Every month-day pair that exists in every year: Feb stops at 28. */
const MONTH_DAY = String.raw`(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\d|30)|02-(?:0[1-9]|1\d|2[0-8]))`;
/** Divisible by 4 but not by 100, or divisible by 400 (year 0 excluded). */
const LEAP_YEAR = String.raw`(?:\d{2}(?:0[48]|[2468][048]|[13579][26])|(?:0[48]|[2468][048]|[13579][26])00)`;

/** The only date shape this API accepts on the wire: a real calendar date. */
export const IsoDateStringSchema = type('string')
  .matching(new RegExp(`^(?:${YEAR}-${MONTH_DAY}|${LEAP_YEAR}-02-29)$`))
  .describe('a valid date (YYYY-MM-DD format)');
