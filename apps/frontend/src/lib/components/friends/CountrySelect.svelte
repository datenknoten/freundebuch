<script lang="ts">
import ChevronDown from 'svelte-heros-v2/ChevronDown.svelte';
import MagnifyingGlass from 'svelte-heros-v2/MagnifyingGlass.svelte';
import { getAppContext } from '$lib/app-context.js';
import { FOCUS_RING } from '$lib/components/ui/focus-ring.js';
import { FORM_CLASSES } from '$lib/components/ui/form-classes.js';
import { SURFACE_CLASSES } from '$lib/components/ui/surface-classes.js';
import { createI18n } from '$lib/i18n/create-i18n.js';
import { type CountryInfoResponse, listCountries } from '$shared';

const currentLanguage = getAppContext().stores.locale.currentLanguage;

const i18n = createI18n();

interface Props {
  /** Currently selected country code */
  value: string;
  /** Whether the input is disabled */
  disabled?: boolean;
  /** Called when a country is selected (viaKeyboard indicates if Enter was pressed) */
  onSelect?: (code: string, viaKeyboard: boolean) => void;
}

let { value, disabled = false, onSelect }: Props = $props();

const countries = $derived(listCountries($currentLanguage));

let query = $state('');
let shouldShowDropdown = $state(false);
let highlightedIndex = $state(-1);
let inputElement = $state<HTMLInputElement | undefined>(undefined);

function filterCountries() {
  const q = query.toLowerCase().trim();
  if (q === '') {
    return countries;
  }
  return countries.filter(
    (country) =>
      country.name.toLowerCase().includes(q) === true ||
      country.code.toLowerCase().includes(q) === true,
  );
}

function findSelectedName() {
  const country = countries.find((c) => c.code === value);
  return country?.name ?? '';
}

const filteredCountries = $derived.by(filterCountries);
const selectedName = $derived.by(findSelectedName);

function selectCountry(country: CountryInfoResponse, viaKeyboard: boolean = false) {
  query = '';
  shouldShowDropdown = false;
  highlightedIndex = -1;
  onSelect?.(country.code, viaKeyboard);
}

function handleInput() {
  shouldShowDropdown = true;
  highlightedIndex = -1;
}

function handleKeydown(e: KeyboardEvent) {
  if (shouldShowDropdown === false) {
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      shouldShowDropdown = true;
    }
    return;
  }

  const list = filteredCountries;

  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault();
      highlightedIndex = Math.min(highlightedIndex + 1, list.length - 1);
      break;
    case 'ArrowUp':
      e.preventDefault();
      highlightedIndex = Math.max(highlightedIndex - 1, -1);
      break;
    case 'Enter': {
      e.preventDefault();
      const highlighted = list[highlightedIndex];
      const topMatch = list[0];
      if (highlighted !== undefined) {
        selectCountry(highlighted, true);
      } else if (query.trim() !== '' && topMatch !== undefined) {
        // No explicit highlight, but the user searched and there are matches:
        // select the top match so Enter confirms the visible result.
        selectCountry(topMatch, true);
      }
      break;
    }
    case 'Escape':
      shouldShowDropdown = false;
      highlightedIndex = -1;
      query = '';
      break;
    case 'Tab':
      shouldShowDropdown = false;
      highlightedIndex = -1;
      query = '';
      break;
  }
}

function resetDropdown() {
  shouldShowDropdown = false;
  highlightedIndex = -1;
  query = '';
}

function handleBlur() {
  setTimeout(resetDropdown, 200);
}

function handleFocus() {
  shouldShowDropdown = true;
}

function focusInput() {
  inputElement?.focus();
}

function activateInput() {
  if (disabled === true) {
    return;
  }
  query = '';
  shouldShowDropdown = true;
  requestAnimationFrame(focusInput);
}

function handleButtonKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
    e.preventDefault();
    activateInput();
  }
}
</script>

<div class="relative">
  <label for="country-input" class={FORM_CLASSES.label}>{$i18n.t('countrySelect.label')}</label>

  <div class="relative">
    {#if value && !shouldShowDropdown}
      <!-- Show selected value as a focusable button -->
      <button
        type="button"
        onclick={activateInput}
        onkeydown={handleButtonKeydown}
        disabled={disabled}
        class="{FORM_CLASSES.inputSm} flex items-center justify-between text-left {disabled
          ? 'opacity-50 cursor-not-allowed bg-gray-50'
          : 'bg-white cursor-pointer hover:border-gray-400'} {FOCUS_RING}"
      >
        <div class="flex items-center gap-2">
          <span class="text-gray-500">{value}</span>
          <span class="text-gray-900">{selectedName}</span>
        </div>
        <ChevronDown class="w-4 h-4 text-gray-400" strokeWidth="2" />
      </button>
    {:else}
      <!-- Show search input -->
      <div class="relative">
        <input
          id="country-input"
          type="text"
          bind:this={inputElement}
          bind:value={query}
          oninput={handleInput}
          onkeydown={handleKeydown}
          onblur={handleBlur}
          onfocus={handleFocus}
          placeholder={$i18n.t('countrySelect.searchCountries')}
          disabled={disabled}
          class="{FORM_CLASSES.inputSm} pr-10"
          autocomplete="off"
          role="combobox"
          aria-expanded={shouldShowDropdown}
          aria-controls="country-select-listbox"
          aria-haspopup="listbox"
          aria-autocomplete="list"
        />

        <MagnifyingGlass class="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" strokeWidth="2" />
      </div>
    {/if}
  </div>

  {#if shouldShowDropdown}
    <ul
      id="country-select-listbox"
      class="absolute z-(--z-popover) w-full mt-1 {SURFACE_CLASSES.listbox}"
      role="listbox"
    >
      {#each filteredCountries as country, index}
        <li role="option" aria-selected={highlightedIndex === index} class="cursor-pointer">
          <button
            type="button"
            onclick={() => selectCountry(country)}
            class="w-full flex items-center gap-3 px-3 py-2 hover:bg-gray-50 transition-colors {highlightedIndex === index ? 'bg-gray-100' : ''} {FOCUS_RING}"
          >
            <span class="text-gray-500 text-sm font-mono w-8">{country.code}</span>
            <span class="font-body text-sm text-gray-900">{country.name}</span>
          </button>
        </li>
      {/each}

      {#if filteredCountries.length === 0}
        <li class="px-3 py-2 text-sm text-gray-500 font-body">{$i18n.t('countrySelect.noMatchingCountries')}</li>
      {/if}
    </ul>
  {/if}
</div>
