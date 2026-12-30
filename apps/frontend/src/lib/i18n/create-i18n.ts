import i18next from 'i18next';
import { createI18nStore } from 'svelte-i18next';

/** A Svelte store of the i18next instance that updates when the language changes. */
export function createI18n() {
  return createI18nStore(i18next);
}
