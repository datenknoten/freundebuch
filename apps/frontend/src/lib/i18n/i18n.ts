import i18next from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import de from '$lib/i18n/locales/de.json';
import en from '$lib/i18n/locales/en.json';

export const DEFAULT_NS = 'translation';
export const SUPPORTED_LANGUAGES = ['en', 'de'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_NAMES: Record<SupportedLanguage, string> = {
  en: 'English',
  de: 'Deutsch',
};

export const LANGUAGE_STORAGE_KEY = 'freundebuch-language';

/** Without `initialLanguage` the language comes from localStorage, then from the browser. */
export async function initI18n(initialLanguage?: SupportedLanguage) {
  await i18next.use(LanguageDetector).init({
    resources: {
      en: { translation: en },
      de: { translation: de },
    },
    lng: initialLanguage,
    fallbackLng: 'en',
    defaultNS: DEFAULT_NS,
    interpolation: {
      // Svelte already escapes.
      escapeValue: false,
    },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
    },
  });

  return i18next;
}
