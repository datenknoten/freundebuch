import { type } from 'arktype';
import { describe, expect, it } from 'vitest';
import { CircleInputSchema } from './circle-input.js';

describe('CircleInputSchema', () => {
  describe('with valid input', () => {
    it('accepts a valid name without color', () => {
      const result = CircleInputSchema({ name: 'Family' });
      expect(result).toEqual({ name: 'Family' });
    });

    it('accepts a valid name with a hex color', () => {
      const result = CircleInputSchema({ name: 'Work', color: '#3B82F6' });
      expect(result).toEqual({ name: 'Work', color: '#3B82F6' });
    });
  });

  describe('with an invalid color', () => {
    it('rejects an invalid hex color without hash', () => {
      const result = CircleInputSchema({ name: 'Work', color: '3B82F6' });
      expect(result.summary).toMatchInlineSnapshot(
        `"color must be a valid hex color (e.g., #3B82F6) or "" (was "3B82F6")"`,
      );
    });

    it('rejects an invalid hex color with wrong length', () => {
      const result = CircleInputSchema({ name: 'Work', color: '#3B8' });
      expect(result.summary).toMatchInlineSnapshot(
        `"color must be a valid hex color (e.g., #3B82F6) or "" (was "#3B8")"`,
      );
    });
  });

  describe('with an empty name', () => {
    it('rejects an empty name', () => {
      const result = CircleInputSchema({ name: '' });
      expect(result.summary).toMatchInlineSnapshot(`"name must be non-empty"`);
    });
  });

  describe('with a parent circle', () => {
    it('accepts a circle id or null', () => {
      const parent = '0d0c4a5e-8a1b-4c2d-9e3f-112233445566';
      expect(CircleInputSchema({ name: 'A', parent_circle_id: parent })).toEqual({
        name: 'A',
        parent_circle_id: parent,
      });
      expect(CircleInputSchema({ name: 'A', parent_circle_id: null })).toEqual({
        name: 'A',
        parent_circle_id: null,
      });
    });

    it('rejects a parent id that is not a uuid', () => {
      expect(CircleInputSchema({ name: 'A', parent_circle_id: 'abc' })).toBeInstanceOf(type.errors);
    });
  });
});
