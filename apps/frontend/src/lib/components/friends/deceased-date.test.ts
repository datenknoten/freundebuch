import { describe, expect, it } from 'vitest';
import { aFriend } from '$lib/test/fixtures.js';
import { useLanguage } from '$lib/test/locale.js';
import { formatDeceasedDate } from './deceased-date.js';
import { isDeceasedDateInFuture } from './is-deceased-date-in-future.js';
import { toDeceasedFormFields } from './to-deceased-form-fields.js';
import { toDeceasedInput } from './to-deceased-input.js';

describe('toDeceasedFormFields / toDeceasedInput', () => {
  it('round-trips a saved month-precision date', () => {
    const friend = aFriend({
      isDeceased: true,
      deceasedDate: '2015-03-01',
      deceasedDatePrecision: 'month',
    });

    expect(toDeceasedInput(toDeceasedFormFields(friend))).toEqual({
      date: '2015-03-01',
      datePrecision: 'month',
    });
  });

  it('round-trips a saved day-precision date', () => {
    const friend = aFriend({
      isDeceased: true,
      deceasedDate: '2015-03-14',
      deceasedDatePrecision: 'day',
    });

    expect(toDeceasedInput(toDeceasedFormFields(friend))).toEqual({
      date: '2015-03-14',
      datePrecision: 'day',
    });
  });

  it('maps a deceased friend without a date to the unknown precision', () => {
    expect(toDeceasedFormFields(aFriend({ isDeceased: true }))).toEqual({
      precision: 'unknown',
      day: '',
      month: '',
      year: '',
    });
  });

  it('maps an unknown date to both null', () => {
    expect(toDeceasedInput({ precision: 'unknown', day: '', month: '', year: '' })).toEqual({
      date: null,
      datePrecision: null,
    });
  });

  it('builds a padded year-precision date', () => {
    expect(toDeceasedInput({ precision: 'year', day: '', month: '', year: '987' })).toEqual({
      date: '0987-01-01',
      datePrecision: 'year',
    });
  });

  it('rejects an empty day', () => {
    expect(toDeceasedInput({ precision: 'day', day: '', month: '', year: '' })).toBeUndefined();
  });

  it('rejects month precision without a picked month', () => {
    expect(
      toDeceasedInput({ precision: 'month', day: '', month: '', year: '2015' }),
    ).toBeUndefined();
  });

  it.each(['', 'abc', '0', '2015.5'])('rejects the year %j', (year) => {
    expect(toDeceasedInput({ precision: 'year', day: '', month: '', year })).toBeUndefined();
    expect(toDeceasedInput({ precision: 'month', day: '', month: '3', year })).toBeUndefined();
  });
});

describe('isDeceasedDateInFuture', () => {
  const today = '2026-12-26';

  it('is true for a date after today', () => {
    expect(isDeceasedDateInFuture({ date: '2026-12-27' }, today)).toBe(true);
  });

  it('is false for today', () => {
    expect(isDeceasedDateInFuture({ date: '2026-12-26' }, today)).toBe(false);
  });

  it('is false for an unknown date', () => {
    expect(isDeceasedDateInFuture({ date: null }, today)).toBe(false);
  });
});

describe('formatDeceasedDate', () => {
  it('formats an exact date in the UI language', async () => {
    await useLanguage('en');
    const text = formatDeceasedDate('2015-03-14', 'day');

    expect(text).toContain('2015');
    expect(text).toContain('14');
    expect(text).toContain('March');
  });

  it('formats month precision without a day, following the UI language', async () => {
    await useLanguage('en');
    expect(formatDeceasedDate('2015-03-01', 'month')).toBe('March 2015');

    await useLanguage('de');
    expect(formatDeceasedDate('2015-03-01', 'month')).toBe('März 2015');
  });

  it('shows only the year for year precision', () => {
    expect(formatDeceasedDate('2015-01-01', 'year')).toBe('2015');
  });
});
