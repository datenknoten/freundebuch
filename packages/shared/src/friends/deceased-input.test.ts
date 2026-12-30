import { type } from 'arktype';
import { describe, expect, it } from 'vitest';
import { formatUtcDate } from '../dates/format-utc-date.js';
import { DeceasedInputSchema } from './deceased-input.js';
import { normalizeDeceasedDate } from './normalize-deceased-date.js';

describe('DeceasedInputSchema', () => {
  it('accepts a date with its precision', () => {
    const result = DeceasedInputSchema({ date: '2015-03-14', date_precision: 'day' });
    expect(result).toEqual({ date: '2015-03-14', date_precision: 'day' });
  });

  it('accepts an unknown date (both null)', () => {
    const result = DeceasedInputSchema({ date: null, date_precision: null });
    expect(result).toEqual({ date: null, date_precision: null });
  });

  it('rejects a date without a precision', () => {
    const result = DeceasedInputSchema({ date: '2015-03-14', date_precision: null });
    expect(result).toBeInstanceOf(type.errors);
  });

  it('rejects a precision without a date', () => {
    const result = DeceasedInputSchema({ date: null, date_precision: 'year' });
    expect(result).toBeInstanceOf(type.errors);
  });

  it('rejects a malformed date', () => {
    const result = DeceasedInputSchema({ date: '2015-03', date_precision: 'month' });
    expect(result).toBeInstanceOf(type.errors);
  });

  it('rejects a date of death in the future', () => {
    const result = DeceasedInputSchema({ date: '2999-01-01', date_precision: 'day' });
    expect(result).toBeInstanceOf(type.errors);
  });

  it('accepts today', () => {
    const today = formatUtcDate(new Date());
    const result = DeceasedInputSchema({ date: today, date_precision: 'day' });
    expect(result).toEqual({ date: today, date_precision: 'day' });
  });

  it('accepts the current year at year precision', () => {
    const date = `${new Date().getUTCFullYear()}-06-15`;
    const result = DeceasedInputSchema({ date, date_precision: 'year' });
    expect(result).toEqual({ date, date_precision: 'year' });
  });
});

describe('normalizeDeceasedDate', () => {
  it('keeps the full date for day precision', () => {
    expect(normalizeDeceasedDate('2015-03-14', 'day')).toBe('2015-03-14');
  });

  it('cuts to the first of the month for month precision', () => {
    expect(normalizeDeceasedDate('2015-03-14', 'month')).toBe('2015-03-01');
  });

  it('cuts to January 1st for year precision', () => {
    expect(normalizeDeceasedDate('2015-03-14', 'year')).toBe('2015-01-01');
  });
});
