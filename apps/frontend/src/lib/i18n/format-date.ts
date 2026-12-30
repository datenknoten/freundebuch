import { getCurrentLanguage } from './get-current-language.js';

/** A date (or timestamp) written in the app language rather than the browser locale. */
export function formatLocalDate(value: Date | string, options: Intl.DateTimeFormatOptions = {}) {
  return new Date(value).toLocaleDateString(getCurrentLanguage(), options);
}
