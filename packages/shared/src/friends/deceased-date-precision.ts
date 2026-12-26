import { type } from 'arktype';

export const DeceasedDatePrecisionSchema = type('"day" | "month" | "year"');

export type DeceasedDatePrecision = typeof DeceasedDatePrecisionSchema.infer;
