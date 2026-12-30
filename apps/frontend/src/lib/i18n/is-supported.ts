import { SUPPORTED_LANGUAGES, type SupportedLanguage } from './i18n.js';

export function isSupported(lang: string): lang is SupportedLanguage {
  return SUPPORTED_LANGUAGES.some((supported) => supported === lang);
}
