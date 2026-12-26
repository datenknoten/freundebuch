import {
  type DeceasedDatePrecision,
  DeceasedDatePrecisionSchema,
} from '@freundebuch/shared/index.js';
import { makeEnumParser } from './make-enum-parser.js';

export const parseDeceasedDatePrecision = makeEnumParser<DeceasedDatePrecision>(
  DeceasedDatePrecisionSchema,
  'DeceasedDatePrecision',
);
