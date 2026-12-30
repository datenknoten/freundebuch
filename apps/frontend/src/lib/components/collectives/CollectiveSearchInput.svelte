<script lang="ts">
import ChevronDown from 'svelte-heros-v2/ChevronDown.svelte';
import MagnifyingGlass from 'svelte-heros-v2/MagnifyingGlass.svelte';
import XMark from 'svelte-heros-v2/XMark.svelte';
import { autoFocus } from '$lib/actions/auto-focus';
import FriendAvatar from '$lib/components/friends/FriendAvatar.svelte';
import { FOCUS_RING } from '$lib/components/ui/focus-ring.js';
import { FORM_CLASSES } from '$lib/components/ui/form-classes.js';
import { SURFACE_CLASSES } from '$lib/components/ui/surface-classes.js';
import { createI18n } from '$lib/i18n/create-i18n.js';
import type { CollectiveListItemResponse } from '$shared';

const i18n = createI18n();

interface Props {
  collectives: CollectiveListItemResponse[];
  /** The currently selected collective ID (external id), or '' when none */
  value: string;
  placeholder?: string;
  disabled?: boolean;
  autofocus?: boolean;
  /** Called when a collective is selected (viaKeyboard is true if Enter was used) */
  onSelect?: (collectiveId: string, viaKeyboard: boolean) => void;
  onClear?: () => void;
  /** Unique ID prefix for ARIA attributes (defaults to 'collective-search') */
  id?: string;
}

let {
  collectives,
  value,
  placeholder,
  disabled = false,
  autofocus = false,
  onSelect,
  onClear,
  id = 'collective-search',
}: Props = $props();

let query = $state('');
let shouldShowDropdown = $state(false);
let highlightedIndex = $state(-1);
let inputElement = $state<HTMLInputElement | undefined>(undefined);

function matchesQuery(c: CollectiveListItemResponse, q: string) {
  return (
    c.name.toLowerCase().includes(q) === true || c.type.name.toLowerCase().includes(q) === true
  );
}

function filterCollectives() {
  const q = query.toLowerCase().trim();
  if (q === '') {
    return collectives;
  }
  return collectives.filter((c) => matchesQuery(c, q));
}

// Filter collectives based on query (matches name or type name).
// An empty query shows the full list as suggestions on focus.
const filteredCollectives = $derived.by(filterCollectives);

// The currently selected collective object, if any.
const selectedCollective = $derived(collectives.find((c) => c.id === value) ?? null);

function selectCollective(collective: CollectiveListItemResponse, viaKeyboard = false) {
  query = '';
  shouldShowDropdown = false;
  highlightedIndex = -1;
  onSelect?.(collective.id, viaKeyboard);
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

  const list = filteredCollectives;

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
        selectCollective(highlighted, true);
      } else if (query.trim() !== '' && topMatch !== undefined) {
        // No explicit highlight, but the user searched and there are matches:
        // select the top match so Enter confirms the visible result.
        selectCollective(topMatch, true);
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
  // Delay hiding the dropdown to allow click events on results.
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
  // Defer focus so the input is rendered before focusing.
  requestAnimationFrame(focusInput);
}

function handleButtonKeydown(e: KeyboardEvent) {
  // Activate the input on Enter, Space, or ArrowDown - let Tab pass through.
  if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
    e.preventDefault();
    activateInput();
  }
}

function handleClear() {
  query = '';
  highlightedIndex = -1;
  onClear?.();
  // Clearing unmounts the selected-value button (the focused element), so move
  // focus to the search input that takes its place instead of letting focus
  // fall back to the document body.
  shouldShowDropdown = false;
  requestAnimationFrame(focusInput);
}
</script>

<div class="relative">
  <div class="relative">
    {#if selectedCollective && !shouldShowDropdown}
      <!-- Show selected collective inline as a focusable control -->
      <div
        class="{FORM_CLASSES.inputSm} pl-3 pr-2 flex items-center justify-between gap-2 {disabled
          ? 'opacity-50 bg-gray-50'
          : 'bg-white'}"
      >
        <button
          type="button"
          {id}
          onclick={activateInput}
          onkeydown={handleButtonKeydown}
          {disabled}
          class="flex items-center gap-2 min-w-0 flex-1 text-left rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest {disabled ? 'cursor-not-allowed' : 'cursor-pointer'}"
        >
          <FriendAvatar
            displayName={selectedCollective.name}
            photoUrl={selectedCollective.photoThumbnailUrl ?? undefined}
            size="sm"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-gray-900">{selectedCollective.name}</span>
            <span class="block truncate text-xs text-gray-500">{selectedCollective.type.name}</span>
          </span>
          <ChevronDown class="w-4 h-4 text-gray-400 flex-shrink-0" strokeWidth="2" />
        </button>
        <button
          type="button"
          onclick={handleClear}
          {disabled}
          aria-label={$i18n.t('common.clear')}
          class="text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0 disabled:cursor-not-allowed {FOCUS_RING}"
        >
          <XMark class="w-4 h-4" strokeWidth="2" />
        </button>
      </div>
    {:else}
      <!-- Show search input -->
      <input
        type="text"
        {id}
        bind:this={inputElement}
        bind:value={query}
        use:autoFocus={autofocus}
        oninput={handleInput}
        onkeydown={handleKeydown}
        onblur={handleBlur}
        onfocus={handleFocus}
        placeholder={placeholder ?? $i18n.t('friendDetail.addToCollective.searchPlaceholder')}
        {disabled}
        class="{FORM_CLASSES.inputSm} pr-10"
        autocomplete="off"
        role="combobox"
        aria-expanded={shouldShowDropdown}
        aria-controls="{id}-listbox"
        aria-haspopup="listbox"
        aria-autocomplete="list"
      />

      <MagnifyingGlass class="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" strokeWidth="2" />
    {/if}
  </div>

  {#if shouldShowDropdown}
    <ul
      id="{id}-listbox"
      class="absolute z-(--z-popover) w-full mt-1 {SURFACE_CLASSES.listbox}"
      role="listbox"
    >
      {#each filteredCollectives as collective, index (collective.id)}
        <li
          role="option"
          aria-selected={highlightedIndex === index}
          class="cursor-pointer"
        >
          <button
            type="button"
            onclick={() => selectCollective(collective)}
            class="w-full flex items-center gap-3 px-3 py-2 hover:bg-gray-50 transition-colors text-left {highlightedIndex === index ? 'bg-gray-100' : ''} {FOCUS_RING}"
          >
            <FriendAvatar
              displayName={collective.name}
              photoUrl={collective.photoThumbnailUrl ?? undefined}
              size="sm"
            />
            <span class="min-w-0 flex-1">
              <span class="block truncate font-body text-sm text-gray-900">{collective.name}</span>
              <span class="block truncate text-xs text-gray-500 font-body">{collective.type.name}</span>
            </span>
          </button>
        </li>
      {/each}

      {#if filteredCollectives.length === 0}
        <li class="px-3 py-2 text-sm text-gray-500 font-body">
          {$i18n.t('friendDetail.addToCollective.noMatches')}
        </li>
      {/if}
    </ul>
  {/if}
</div>
