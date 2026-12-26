import { type } from 'arktype';
import { describe, expect, it } from 'vitest';
import { IsoDateFilterSchema } from './iso-date-filter-schema.js';
import { IsoDateStringSchema } from './iso-date-string-schema.js';

describe('IsoDateStringSchema', () => {
  describe('with a YYYY-MM-DD string', () => {
    it.each(['2024-02-29', '2000-02-29', '0001-01-01', '9999-12-31', '2023-04-30', '2023-12-31'])(
      'accepts %j unchanged',
      (value) => {
        expect(IsoDateStringSchema(value)).toBe(value);
      },
    );
  });

  describe('with any other shape', () => {
    it.each(['', '2024-2-29', '29.02.2024', '2024-02-29T00:00:00Z', ' 2024-02-29'])(
      'rejects %j',
      (value) => {
        expect(IsoDateStringSchema(value)).toBeInstanceOf(type.errors);
      },
    );

    it('describes the expected format in the error', () => {
      expect(String(IsoDateStringSchema('nope'))).toContain('YYYY-MM-DD');
    });
  });

  describe('with a well-formed but impossible date', () => {
    it.each([
      '2023-02-29',
      '1900-02-29',
      '2023-02-30',
      '2024-04-31',
      '2024-13-01',
      '2024-00-10',
      '2024-01-00',
      '2024-01-32',
      '0000-01-01',
      '0000-02-29',
    ])('rejects %j', (value) => {
      expect(IsoDateStringSchema(value)).toBeInstanceOf(type.errors);
    });
  });

  // The MCP server lists tool input schemas as JSON Schema; a predicate
  // (.narrow) would make the conversion throw and break tools/list.
  it('converts to JSON Schema', () => {
    expect(IsoDateStringSchema.toJsonSchema()).toMatchObject({ type: 'string' });
  });
});

describe('IsoDateFilterSchema', () => {
  describe('with an empty string', () => {
    it('accepts it as no filter', () => {
      expect(IsoDateFilterSchema('')).toBe('');
    });
  });

  describe('with a malformed date', () => {
    it('rejects it', () => {
      expect(IsoDateFilterSchema('2024/01/01')).toBeInstanceOf(type.errors);
    });
  });
});
