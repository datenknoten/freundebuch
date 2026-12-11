import { ValidationError } from '@datenknoten/kit';
import { describe, expect, it } from 'vitest';
import { FacetedSearchQuerySchema, parseFacetedSearchQuery } from './faceted-search-query.js';

function parse(query: Record<string, string>) {
  const validated = FacetedSearchQuerySchema.assert(query);
  return parseFacetedSearchQuery(validated);
}

describe('parseFacetedSearchQuery', () => {
  describe('relationship_category filter', () => {
    it('keeps every known category', () => {
      const options = parse({ relationship_category: 'family, social' });
      expect(options.filters.relationship_category).toEqual(['family', 'social']);
    });

    it('leaves the filter unset when the parameter is absent', () => {
      const options = parse({});
      expect(options.filters.relationship_category).toBeUndefined();
    });

    it('throws a ValidationError naming every unknown category', () => {
      expect(() => parse({ relationship_category: 'family,enemies,rivals' })).toThrow(
        new ValidationError('Invalid relationship_category: enemies, rivals', {
          relationship_category: ['enemies', 'rivals'],
        }),
      );
    });
  });

  describe('circles filter', () => {
    const CIRCLE_ID = '0d0c4a5e-8a1b-4c2d-9e3f-112233445566';

    it('keeps no-circle and circle ids', () => {
      const options = parse({ circles: `no-circle,${CIRCLE_ID}` });
      expect(options.filters.circles).toEqual(['no-circle', CIRCLE_ID]);
    });

    it('throws a ValidationError naming every malformed circle id', () => {
      expect(() => parse({ circles: `abc,no-circle,${CIRCLE_ID}` })).toThrow(
        new ValidationError('Invalid circles: abc', { circles: ['abc'] }),
      );
    });
  });
});
