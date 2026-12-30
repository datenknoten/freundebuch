import i18next from 'i18next';
import { LANGUAGE_STORAGE_KEY, type SupportedLanguage } from './i18n.js';

/** Also sets the `lang` attribute of the document and remembers the choice in localStorage. */
export async function changeLanguage(lang: SupportedLanguage) {
  await i18next.changeLanguage(lang);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  }
}
