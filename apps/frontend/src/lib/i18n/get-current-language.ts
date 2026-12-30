import i18next from 'i18next';
import { isSupported } from './is-supported.js';

/** The active language without its region (`en-US` → `en`); `en` when it is not supported. */
export function getCurrentLanguage() {
  const shortLang = i18next.language?.split('-')[0] ?? '';
  return isSupported(shortLang) === true ? shortLang : 'en';
}
