import { type Traversal, type } from 'arktype';

const ProfessionalHistoryFieldsSchema = type({
  'job_title?': 'string | null',
  'organization?': 'string | null',
  'department?': 'string | null',
  'notes?': 'string | null',
  from_month: '1 <= number.integer <= 12',
  from_year: 'number.integer',
  'to_month?': '1 <= number.integer <= 12 | null',
  'to_year?': 'number.integer | null',
  is_primary: 'boolean = false',
});

function hasText(value: string | null | undefined) {
  return value !== null && value !== undefined && value.trim().length > 0;
}

export interface ProfessionalHistoryRuleInput {
  jobTitle?: string | null;
  organization?: string | null;
  fromMonth: number;
  fromYear: number;
  toMonth?: number | null;
  toYear?: number | null;
}

export type ProfessionalHistoryProblem =
  | 'missing_title_or_organization'
  | 'partial_end_date'
  | 'end_before_start';

const PROFESSIONAL_HISTORY_MESSAGES = {
  missing_title_or_organization:
    'a professional history entry with either job_title or organization',
  partial_end_date: 'a professional history entry with both to_month and to_year set or both null',
  end_before_start: 'a professional history entry with end date after or equal to start date',
} as const satisfies Record<ProfessionalHistoryProblem, string>;

/**
 * Returns the rule a professional history entry breaks, or `undefined` when it holds.
 * Each boundary maps the code to messages with its own field names.
 */
export function findProfessionalHistoryProblem(entry: ProfessionalHistoryRuleInput) {
  if (hasText(entry.jobTitle) === false && hasText(entry.organization) === false) {
    return 'missing_title_or_organization';
  }

  const toMonth = entry.toMonth ?? undefined;
  const toYear = entry.toYear ?? undefined;

  if (toMonth === undefined && toYear === undefined) {
    return undefined;
  }
  if (toMonth === undefined || toYear === undefined) {
    return 'partial_end_date';
  }
  if (toYear < entry.fromYear || (toYear === entry.fromYear && toMonth < entry.fromMonth)) {
    return 'end_before_start';
  }
  return undefined;
}

function checkProfessionalHistory(
  data: typeof ProfessionalHistoryFieldsSchema.infer,
  ctx: Traversal,
) {
  const problem = findProfessionalHistoryProblem({
    jobTitle: data.job_title,
    organization: data.organization,
    fromMonth: data.from_month,
    fromYear: data.from_year,
    toMonth: data.to_month,
    toYear: data.to_year,
  });
  if (problem !== undefined) {
    return ctx.mustBe(PROFESSIONAL_HISTORY_MESSAGES[problem]);
  }
  return true;
}

export const ProfessionalHistoryInputSchema =
  ProfessionalHistoryFieldsSchema.narrow(checkProfessionalHistory);

export type ProfessionalHistoryInput = typeof ProfessionalHistoryInputSchema.infer;
