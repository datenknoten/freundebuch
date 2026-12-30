import { AppError } from '@datenknoten/kit';

/** The root AGENTS.md has no section with the heading that an ablation removes. */
export class UnknownSectionError extends AppError {
  constructor(heading: string) {
    super(`The root AGENTS.md has no section "${heading}".`, { code: 'UNKNOWN_SECTION' });
  }
}
