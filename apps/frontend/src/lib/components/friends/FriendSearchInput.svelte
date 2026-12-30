<script lang="ts">
import ChevronDown from 'svelte-heros-v2/ChevronDown.svelte';
import MagnifyingGlass from 'svelte-heros-v2/MagnifyingGlass.svelte';
import XMark from 'svelte-heros-v2/XMark.svelte';
import { autoFocus } from '$lib/actions/auto-focus.js';
import { getAppContext } from '$lib/app-context.js';
import FriendAvatar from '$lib/components/friends/FriendAvatar.svelte';
import { FOCUS_RING } from '$lib/components/ui/focus-ring.js';
import { FORM_CLASSES } from '$lib/components/ui/form-classes.js';
import Spinner from '$lib/components/ui/Spinner.svelte';
import { SURFACE_CLASSES } from '$lib/components/ui/surface-classes.js';
import { createI18n } from '$lib/i18n/create-i18n.js';
import type { FriendSearchResultResponse } from '$shared';

const i18n = createI18n();
const { api, stores } = getAppContext();
const friends = stores.friends;

interface Props {
  /** Placeholder text for the input */
  placeholder?: string;
  /** Friend ID to exclude from search results (e.g., current friend) */
  excludeFriendId?: string;
  /** Maximum number of results to show */
  limit?: number;
  /** Whether the input is disabled */
  disabled?: boolean;
  /** Whether to autofocus the input on mount */
  autofocus?: boolean;
  /** Currently selected friend, shown inline as the combobox value */
  selected?: FriendSearchResultResponse | null;
  /** Called when a friend is selected (viaKeyboard is true if Enter was used) */
  onSelect?: (friend: FriendSearchResultResponse, viaKeyboard: boolean) => void;
  /** Called when the current selection is cleared */
  onClear?: () => void;
  /** Returns a disabled label for a friend (e.g. "Already a member"), or null if enabled */
  disabledCheck?: (friend: FriendSearchResultResponse) => string | null;
  /** Override the "no results" text (defaults to i18n friendSearch.noResults) */
  noResultsText?: string;
  /** Unique ID prefix for ARIA attributes (defaults to 'friend-search') */
  id?: string;
}

let {
  placeholder,
  excludeFriendId,
  limit = 10,
  disabled = false,
  autofocus = false,
  selected = null,
  onSelect,
  onClear,
  disabledCheck,
  noResultsText,
  id = 'friend-search',
}: Props = $props();

let query = $state('');
let results = $state<FriendSearchResultResponse[]>([]);
let suggestions = $state<FriendSearchResultResponse[]>([]);
let hasLoadedSuggestions = $state(false);
let isSearching = $state(false);
let isLoadingSuggestions = $state(false);
let shouldShowDropdown = $state(false);
let highlightedIndex = $state(-1);
let inputElement = $state<HTMLInputElement | undefined>(undefined);
let debounceTimeout: ReturnType<typeof setTimeout> | null = null;

// When there is no query, show the suggestion list (like the relationship-type
// and postal-code dropdowns, which surface options on focus).
let displayResults = $derived(query.trim() !== '' ? results : suggestions);
let isLoading = $derived(query.trim() !== '' ? isSearching : isLoadingSuggestions);

function isItemDisabled(friend: FriendSearchResultResponse) {
  return disabledCheck?.(friend) ?? null;
}

function isItemSelectable(friend: FriendSearchResultResponse) {
  const label = isItemDisabled(friend);
  return label === null || label === '';
}

function findNextSelectableIndex(current: number, direction: 1 | -1) {
  let next = current + direction;
  while (next >= 0 && next < displayResults.length) {
    const candidate = displayResults[next];
    if (candidate !== undefined && isItemSelectable(candidate) === true) {
      return next;
    }
    next += direction;
  }
  // If going down and nothing found, stay at current; if going up past -1, allow -1
  if (direction === -1 && next < 0) {
    return -1;
  }
  return current;
}

// Load an initial list of friends to show before the user types anything.
async function loadSuggestions() {
  if (hasLoadedSuggestions === true || isLoadingSuggestions === true) {
    return;
  }

  isLoadingSuggestions = true;
  try {
    const { data: list } = await api.friends.listFriends({
      pageSize: limit,
      sortBy: 'display_name',
      sortOrder: 'asc',
    });
    suggestions = list
      .filter((f) => f.id !== excludeFriendId)
      .map((f) => ({
        id: f.id,
        displayName: f.displayName,
        photoThumbnailUrl: f.photoThumbnailUrl,
      }));
    hasLoadedSuggestions = true;
  } catch {
    suggestions = [];
  } finally {
    isLoadingSuggestions = false;
    if (query.trim() === '') {
      highlightedIndex = findNextSelectableIndex(-1, 1);
    }
  }
}

function handleInput() {
  if (debounceTimeout !== null) {
    clearTimeout(debounceTimeout);
  }

  shouldShowDropdown = true;

  if (query.trim() === '') {
    results = [];
    highlightedIndex = findNextSelectableIndex(-1, 1);
    return;
  }

  debounceTimeout = setTimeout(performSearch, 300);
}

async function performSearch() {
  if (query.trim() === '') {
    results = [];
    return;
  }

  isSearching = true;
  try {
    results = await friends.searchFriends({ query, excludeFriendId, limit });
    shouldShowDropdown = true;
    highlightedIndex = findNextSelectableIndex(-1, 1);
  } catch {
    results = [];
  } finally {
    isSearching = false;
  }
}

function selectFriend(friend: FriendSearchResultResponse, viaKeyboard = false) {
  if (isItemSelectable(friend) === false) {
    return;
  }
  query = '';
  results = [];
  shouldShowDropdown = false;
  highlightedIndex = -1;
  onSelect?.(friend, viaKeyboard);
}

function focusInput() {
  inputElement?.focus();
}

function clearSelection() {
  if (disabled === true) {
    return;
  }
  onClear?.();
  // Re-open the search so the user can pick another friend straight away.
  query = '';
  requestAnimationFrame(focusInput);
}

// Open the search input and dropdown from the inline selected-value button.
function activateInput() {
  if (disabled === true) {
    return;
  }
  query = '';
  shouldShowDropdown = true;
  void loadSuggestions();
  requestAnimationFrame(focusInput);
}

function handleButtonKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
    e.preventDefault();
    activateInput();
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (shouldShowDropdown === false) {
    // Match the relationship-type / postal-code dropdowns: open on ArrowDown/Enter.
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      shouldShowDropdown = true;
      if (query.trim() === '') {
        void loadSuggestions();
      }
    }
    return;
  }

  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault();
      highlightedIndex = findNextSelectableIndex(highlightedIndex, 1);
      break;
    case 'ArrowUp':
      e.preventDefault();
      highlightedIndex = findNextSelectableIndex(highlightedIndex, -1);
      break;
    case 'Enter': {
      e.preventDefault();
      const highlighted = displayResults[highlightedIndex];
      if (highlighted !== undefined) {
        selectFriend(highlighted, true);
      }
      break;
    }
    case 'Escape':
      shouldShowDropdown = false;
      highlightedIndex = -1;
      break;
    case 'Tab':
      shouldShowDropdown = false;
      highlightedIndex = -1;
      break;
  }
}

function hideDropdown() {
  shouldShowDropdown = false;
  highlightedIndex = -1;
}

function handleBlur() {
  // Delay hiding dropdown to allow click events on results
  setTimeout(hideDropdown, 200);
}

function handleFocus() {
  shouldShowDropdown = true;
  if (query.trim() === '') {
    void loadSuggestions();
  }
}
</script>

<div class="relative">
  <div class="relative">
    {#if selected && !shouldShowDropdown}
      <!-- Selected friend shown inline (click to change, like the relationship-type dropdown) -->
      <div class="flex items-center gap-2">
        <button
          type="button"
          {id}
          onclick={activateInput}
          onkeydown={handleButtonKeydown}
          {disabled}
          class="{FORM_CLASSES.inputSm} flex-1 min-w-0 flex items-center justify-between text-left {disabled
            ? 'opacity-50 cursor-not-allowed bg-gray-50'
            : 'bg-white cursor-pointer hover:border-gray-400'} {FOCUS_RING}"
          aria-haspopup="listbox"
        >
          <span class="flex items-center gap-3 min-w-0">
            <FriendAvatar
              displayName={selected.displayName}
              photoUrl={selected.photoThumbnailUrl}
              size="sm"
            />
            <span class="truncate text-gray-900">{selected.displayName}</span>
          </span>
          <ChevronDown class="w-4 h-4 text-gray-400 flex-shrink-0" strokeWidth="2" />
        </button>
        <button
          type="button"
          onclick={clearSelection}
          {disabled}
          class="p-2 text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-50 {FOCUS_RING}"
          aria-label={$i18n.t('common.clear')}
        >
          <XMark class="w-4 h-4" strokeWidth="2" />
        </button>
      </div>
    {:else}
      <input
        type="text"
        {id}
        use:autoFocus={autofocus && !selected}
        bind:this={inputElement}
        bind:value={query}
        oninput={handleInput}
        onkeydown={handleKeydown}
        onblur={handleBlur}
        onfocus={handleFocus}
        placeholder={placeholder ?? $i18n.t('friends.search')}
        {disabled}
        class="{FORM_CLASSES.inputSm} pr-10"
        autocomplete="off"
        role="combobox"
        aria-expanded={shouldShowDropdown}
        aria-controls="{id}-listbox"
        aria-haspopup="listbox"
        aria-autocomplete="list"
      />

      {#if isLoading}
        <Spinner size="sm" class="absolute right-3 top-1/2 -translate-y-1/2" />
      {:else}
        <MagnifyingGlass class="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" strokeWidth="2" />
      {/if}
    {/if}
  </div>

  {#if shouldShowDropdown}
    <ul
      id="{id}-listbox"
      class="absolute z-(--z-popover) w-full mt-1 {SURFACE_CLASSES.listbox}"
      role="listbox"
    >
      {#each displayResults as friend, index (friend.id)}
        {@const disabledLabel = isItemDisabled(friend)}
        <li
          role="option"
          aria-selected={highlightedIndex === index}
          aria-disabled={disabledLabel !== null}
        >
          <button
            type="button"
            onclick={() => selectFriend(friend)}
            disabled={disabledLabel !== null}
            class="w-full flex items-center gap-3 px-3 py-2 transition-colors {disabledLabel !== null ? 'opacity-50 cursor-not-allowed bg-gray-50' : 'hover:bg-gray-50'} {highlightedIndex === index && disabledLabel === null ? 'bg-gray-100' : ''} {FOCUS_RING}"
          >
            <FriendAvatar
              displayName={friend.displayName}
              photoUrl={friend.photoThumbnailUrl}
              size="sm"
            />
            <span class="font-body text-sm {disabledLabel !== null ? 'text-gray-500' : 'text-gray-900'}">{friend.displayName}</span>
            {#if disabledLabel}
              <span class="ml-auto text-xs text-gray-400 font-body italic">{disabledLabel}</span>
            {/if}
          </button>
        </li>
      {/each}

      {#if displayResults.length === 0 && !isLoading}
        <li class="px-3 py-2 text-sm text-gray-500 font-body">
          {noResultsText ?? $i18n.t('friendSearch.noResults')}
        </li>
      {/if}
    </ul>
  {/if}
</div>
