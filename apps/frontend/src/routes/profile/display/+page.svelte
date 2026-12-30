<script lang="ts">
import { getAppContext } from '$lib/app-context.js';
import AlertBanner from '$lib/components/AlertBanner.svelte';
import FormCheckbox from '$lib/components/ui/FormCheckbox.svelte';
import FormSelect from '$lib/components/ui/FormSelect.svelte';
import PageShell from '$lib/components/ui/PageShell.svelte';
import { createI18n } from '$lib/i18n/create-i18n.js';
import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES, type SupportedLanguage } from '$lib/i18n/i18n.js';
import { type BirthdayFormat, listCountries, type UserPreferences } from '$shared';

const auth = getAppContext().stores.auth;
const birthdayFormat = auth.birthdayFormat;
const defaultCountry = auth.defaultCountry;
const showShortcutHints = auth.showShortcutHints;
const locale = getAppContext().stores.locale;
const currentLanguage = locale.currentLanguage;

const i18n = createI18n();

let hasSaved = $state(false);

async function persistPreferences(newPreferences: Partial<UserPreferences>) {
  hasSaved = false;
  try {
    await auth.updatePreferences(newPreferences);
    hasSaved = true;
  } catch {
    // The store retries with backoff and then gives up: no confirmation to show.
  }
}

function handleBirthdayFormatChange(format: BirthdayFormat) {
  void persistPreferences({ birthdayFormat: format });
}

function handleLanguageChange(lang: SupportedLanguage) {
  // The interface switching language is its own confirmation, and the store
  // swallows persistence failures, so there is nothing to confirm here.
  hasSaved = false;
  void locale.setLanguage(lang);
}

function handleDefaultCountryChange(code: string) {
  void persistPreferences({ defaultCountry: code === '' ? null : code });
}

function handleShortcutHintsChange(enabled: boolean) {
  void persistPreferences({ showShortcutHints: enabled });
}

let languageOptions = $derived(
  SUPPORTED_LANGUAGES.map((lang) => ({ value: lang, label: LANGUAGE_NAMES[lang] })),
);

let countryOptions = $derived(
  listCountries($currentLanguage).map((c) => ({ value: c.code, label: c.name })),
);

let birthdayFormatOptions = $derived([
  { value: 'iso' as BirthdayFormat, label: $i18n.t('profile.preferences.birthdayFormats.iso') },
  { value: 'us' as BirthdayFormat, label: $i18n.t('profile.preferences.birthdayFormats.us') },
  { value: 'eu' as BirthdayFormat, label: $i18n.t('profile.preferences.birthdayFormats.eu') },
  { value: 'long' as BirthdayFormat, label: $i18n.t('profile.preferences.birthdayFormats.long') },
]);
</script>

<svelte:head>
  <title>{$i18n.t('profile.hub.cards.display.title')} | Freundebuch</title>
</svelte:head>

<PageShell
  width="detail"
  title={$i18n.t('profile.hub.cards.display.title')}
  subtitle={$i18n.t('profile.hub.cards.display.description')}
  back={{ href: '/profile', label: $i18n.t('profile.hub.backToProfile') }}
>
  {#if hasSaved}
    <div class="mb-4">
      <AlertBanner variant="success">{$i18n.t('profile.display.saved')}</AlertBanner>
    </div>
  {/if}

  <div class="space-y-4">
    <div class="max-w-xs">
      <FormSelect
        id="language"
        label={$i18n.t('profile.preferences.language')}
        bind:value={() => $currentLanguage, handleLanguageChange}
        options={languageOptions}
      />
    </div>

    <div class="max-w-xs">
      <FormSelect
        id="birthday-format"
        label={$i18n.t('profile.preferences.birthdayFormat')}
        bind:value={() => $birthdayFormat, handleBirthdayFormatChange}
        options={birthdayFormatOptions}
        helper={$i18n.t('profile.preferences.birthdayFormatHelp')}
      />
    </div>

    <div class="max-w-xs">
      <FormSelect
        id="default-country"
        label={$i18n.t('profile.preferences.defaultCountry')}
        bind:value={() => $defaultCountry ?? '', handleDefaultCountryChange}
        options={countryOptions}
        placeholderOption={$i18n.t('profile.preferences.defaultCountryNone')}
        helper={$i18n.t('profile.preferences.defaultCountryHelp')}
      />
    </div>

    <div>
      <FormCheckbox
        id="shortcut-hints"
        label={$i18n.t('profile.preferences.shortcutHints')}
        bind:checked={() => $showShortcutHints, handleShortcutHintsChange}
      />
      <p class="mt-1 text-xs font-body text-gray-500 ml-6">
        {$i18n.t('profile.preferences.shortcutHintsHelp')}
      </p>
    </div>
  </div>
</PageShell>
