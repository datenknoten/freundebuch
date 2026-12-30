<script lang="ts">
import { tick } from 'svelte';
import Funnel from 'svelte-heros-v2/Funnel.svelte';
import { getAppContext } from '$lib/app-context.js';
import CircleChip from '$lib/components/circles/CircleChip.svelte';
import Button from '$lib/components/ui/Button.svelte';
import { CODE_CLASSES } from '$lib/components/ui/code-classes.js';
import { FORM_CLASSES } from '$lib/components/ui/form-classes.js';
import Modal from '$lib/components/ui/Modal.svelte';
import { createI18n } from '$lib/i18n/create-i18n.js';
import { FILTER_CATEGORY_LABELS } from '$lib/shortcuts/config.js';
import { getKeyboardHint } from '$lib/utils/keyboard-hint.js';
import {
  type ArrayFacetField,
  type CircleFacetValueResponse,
  countryDisplayName,
  type FacetFilters,
  type FacetGroupsResponse,
  isArrayFacetField,
} from '$shared';

const keyboardModes = getAppContext().stores.keyboardModes;
const filterModeCategory = keyboardModes.filter.category;
const filterModePrefix = keyboardModes.filter.prefix;
const isFilterModeActive = keyboardModes.filter.isActive;

const currentLanguage = getAppContext().stores.locale.currentLanguage;

const i18n = createI18n();

interface Props {
  facets: FacetGroupsResponse | null;
  activeFilters: FacetFilters;
  onFilterChange: (filters: FacetFilters) => void;
  isLoading?: boolean;
}

let { facets, activeFilters, onFilterChange, isLoading = false }: Props = $props();

// Filter circles to only show those with members (count > 0)
let circlesWithMembers = $derived<CircleFacetValueResponse[]>(
  facets?.circles.filter((c) => c.count > 0) ?? [],
);
let isOpen = $state(false);

// References for auto-scrolling to sections
let locationSectionRef = $state<HTMLDivElement | null>(null);
let professionalSectionRef = $state<HTMLDivElement | null>(null);
let relationshipSectionRef = $state<HTMLDivElement | null>(null);
let circlesSectionRef = $state<HTMLDivElement | null>(null);
let modalContentRef = $state<HTMLDivElement | null>(null);

// Maximum items to show with keyboard hints (26 letters * 9 numbers = 234 max)
const MAX_KEYBOARD_ITEMS = 234;

// Flat list of filter values for a category, for keyboard navigation
function getCategoryValues(category: string) {
  if (facets === null) {
    return [];
  }

  switch (category) {
    case 'country':
      return (
        facets.location
          .find((g) => g.field === 'country')
          ?.values.slice(0, MAX_KEYBOARD_ITEMS)
          .map((v) => ({ field: 'country' as ArrayFacetField, value: v.value })) ?? []
      );
    case 'city':
      return (
        facets.location
          .find((g) => g.field === 'city')
          ?.values.slice(0, MAX_KEYBOARD_ITEMS)
          .map((v) => ({ field: 'city' as ArrayFacetField, value: v.value })) ?? []
      );
    case 'organization':
      return (
        facets.professional
          .find((g) => g.field === 'organization')
          ?.values.slice(0, MAX_KEYBOARD_ITEMS)
          .map((v) => ({ field: 'organization' as ArrayFacetField, value: v.value })) ?? []
      );
    case 'job_title':
      return (
        facets.professional
          .find((g) => g.field === 'job_title')
          ?.values.slice(0, MAX_KEYBOARD_ITEMS)
          .map((v) => ({ field: 'job_title' as ArrayFacetField, value: v.value })) ?? []
      );
    case 'department':
      return (
        facets.professional
          .find((g) => g.field === 'department')
          ?.values.slice(0, MAX_KEYBOARD_ITEMS)
          .map((v) => ({ field: 'department' as ArrayFacetField, value: v.value })) ?? []
      );
    case 'relationship_category':
      return (
        facets.relationship
          .find((g) => g.field === 'relationship_category')
          ?.values.map((v) => ({
            field: 'relationship_category' as ArrayFacetField,
            value: v.value,
          })) ?? []
      );
    case 'circles':
      // Include "no-circle" option plus all circles with members
      return [
        { field: 'circles' as ArrayFacetField, value: 'no-circle' },
        ...circlesWithMembers.slice(0, MAX_KEYBOARD_ITEMS - 1).map((c) => ({
          field: 'circles' as ArrayFacetField,
          value: c.value,
        })),
      ];
    default:
      return [];
  }
}

let currentCategoryValues = $derived(
  $filterModeCategory !== null && $filterModeCategory !== ''
    ? getCategoryValues($filterModeCategory)
    : [],
);

function scrollWhenFilterModeActivates() {
  if ($isFilterModeActive === true && $filterModeCategory !== null && $filterModeCategory !== '') {
    void scrollToSelectedCategory();
  }
}

$effect(scrollWhenFilterModeActivates);

// Waits for the modal to render before scrolling to the selected category section.
async function scrollToSelectedCategory() {
  await tick();
  const category = $filterModeCategory;
  let targetRef: HTMLDivElement | null = null;

  if (category === 'country' || category === 'city') {
    targetRef = locationSectionRef;
  } else if (category === 'organization' || category === 'job_title' || category === 'department') {
    targetRef = professionalSectionRef;
  } else if (category === 'relationship_category') {
    targetRef = relationshipSectionRef;
  } else if (category === 'circles') {
    targetRef = circlesSectionRef;
  }

  if (targetRef !== null && modalContentRef !== null) {
    targetRef.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function closeKeyboardFilterMode() {
  isFilterModeActive.set(false);
  filterModeCategory.set(null);
  filterModePrefix.set(null);
}

function closeDropdown() {
  isOpen = false;
}

// Called from keyboard shortcuts
export function toggleFilterByIndex(index: number) {
  const entry = currentCategoryValues[index];
  if (entry === undefined) {
    return;
  }
  toggleFilter(entry.field, entry.value);
}

function addActiveArrayFilterCount(sum: number, [field, value]: [string, unknown]) {
  if (isArrayFacetField(field as keyof FacetFilters) === true && Array.isArray(value) === true) {
    return sum + value.length;
  }
  return sum;
}

let activeCount = $derived(Object.entries(activeFilters).reduce(addActiveArrayFilterCount, 0));

// Circles count only when they have members
let hasFacets = $derived(
  facets !== null &&
    (facets.location.length > 0 ||
      facets.professional.length > 0 ||
      facets.relationship.length > 0 ||
      circlesWithMembers.length > 0),
);

function toggleFilter(field: ArrayFacetField, value: string) {
  const current = activeFilters[field] ?? [];
  const newValues =
    current.includes(value) === true ? current.filter((v) => v !== value) : [...current, value];

  onFilterChange({
    ...activeFilters,
    [field]: newValues.length > 0 ? newValues : undefined,
  });
}

function isFilterActive(field: ArrayFacetField, value: string) {
  return (activeFilters[field] ?? []).includes(value);
}

function handleClickOutside(event: MouseEvent) {
  const target = event.target as HTMLElement;
  if (target.closest('.facet-dropdown') === null) {
    isOpen = false;
  }
}

function removeOutsideClickListener() {
  document.removeEventListener('click', handleClickOutside);
}

function listenForOutsideClicksWhileOpen() {
  if (isOpen === false) {
    return undefined;
  }
  document.addEventListener('click', handleClickOutside);
  return removeOutsideClickListener;
}

$effect(listenForOutsideClicksWhileOpen);

function handleWindowKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isOpen === true && $isFilterModeActive === false) {
    e.preventDefault();
    e.stopPropagation();
    closeDropdown();
  }
}
</script>

<!-- Escape closes the anchored dropdown. The keyboard-filter modal owns its own
     Escape handling (native <dialog>), so it must not be handled twice. -->
<svelte:window onkeydown={handleWindowKeydown} />

<div class="relative facet-dropdown">
  <Button
    variant={activeCount > 0 ? 'secondaryAccent' : 'secondary'}
    size="sm"
    loading={isLoading && !hasFacets}
    onclick={(e) => {
      e.stopPropagation();
      isOpen = !isOpen;
    }}
  >
    {#if !(isLoading && !hasFacets)}
      <Funnel class="w-4 h-4" strokeWidth="2" />
    {/if}
    <span>{$i18n.t('search.filtersTitle')}</span>
    {#if activeCount > 0}
      <span class="bg-forest text-white text-xs rounded-full px-1.5 min-w-[1.25rem] text-center">
        {activeCount}
      </span>
    {/if}
  </Button>

  <!-- Keyboard filter mode shows the whole facet list as a modal dialog
       (independent of the anchored dropdown's own `isOpen`). -->
  {#if hasFacets && $isFilterModeActive && $filterModeCategory}
    <Modal title={$i18n.t('search.filtersTitle')} size="lg" onClose={closeKeyboardFilterMode}>
      <div bind:this={modalContentRef}>
        <!-- Location Facets -->
        {#if facets && facets.location.length > 0}
          <div class="mb-4" bind:this={locationSectionRef}>
            <h4 class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
              {$i18n.t('facets.sections.location')}
            </h4>
            {#each facets.location as group}
              {@const isKeyboardCategory = $filterModeCategory === group.field}
              <div class="mb-2" class:bg-amber-50={isKeyboardCategory} class:rounded={isKeyboardCategory} class:p-2={isKeyboardCategory}>
                <span class="text-xs text-gray-400">{group.label}</span>
                <div class="mt-1 space-y-1">
                  {#each group.values.slice(0, 27) as facet, i}
                    <label
                      class="flex items-center gap-2 cursor-pointer hover:bg-gray-50 p-1 rounded text-sm"
                    >
                      {#if isKeyboardCategory}
                        <kbd class="{CODE_CLASSES.kbd} min-w-5 text-center">{getKeyboardHint(i)}</kbd>
                      {/if}
                      <input
                        type="checkbox"
                        checked={isFilterActive(group.field, facet.value)}
                        onchange={() => toggleFilter(group.field, facet.value)}
                        class={FORM_CLASSES.checkbox}
                      />
                      <span class="flex-1 truncate">{group.field === 'country' ? countryDisplayName(facet.value, $currentLanguage) : facet.value}</span>
                      <span class="text-xs text-gray-400">{facet.count}</span>
                    </label>
                  {/each}
                </div>
              </div>
            {/each}
          </div>
        {/if}

        <!-- Professional Facets -->
        {#if facets && facets.professional.length > 0}
          <div class="mb-4 pt-2 border-t border-gray-100" bind:this={professionalSectionRef}>
            <h4 class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
              {$i18n.t('facets.sections.professional')}
            </h4>
            {#each facets.professional as group}
              {@const isKeyboardCategory = $filterModeCategory === group.field}
              <div class="mb-2" class:bg-amber-50={isKeyboardCategory} class:rounded={isKeyboardCategory} class:p-2={isKeyboardCategory}>
                <span class="text-xs text-gray-400">{group.label}</span>
                <div class="mt-1 space-y-1">
                  {#each group.values.slice(0, 27) as facet, i}
                    <label
                      class="flex items-center gap-2 cursor-pointer hover:bg-gray-50 p-1 rounded text-sm"
                    >
                      {#if isKeyboardCategory}
                        <kbd class="{CODE_CLASSES.kbd} min-w-5 text-center">{getKeyboardHint(i)}</kbd>
                      {/if}
                      <input
                        type="checkbox"
                        checked={isFilterActive(group.field, facet.value)}
                        onchange={() => toggleFilter(group.field, facet.value)}
                        class={FORM_CLASSES.checkbox}
                      />
                      <span class="flex-1 truncate">{group.field === 'country' ? countryDisplayName(facet.value, $currentLanguage) : facet.value}</span>
                      <span class="text-xs text-gray-400">{facet.count}</span>
                    </label>
                  {/each}
                </div>
              </div>
            {/each}
          </div>
        {/if}

        <!-- Relationship Facets -->
        {#if facets && facets.relationship.length > 0}
          <div class="pt-2 border-t border-gray-100 mb-4" bind:this={relationshipSectionRef}>
            <h4 class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
              {$i18n.t('facets.sections.relationship')}
            </h4>
            {#each facets.relationship as group}
              {@const isKeyboardCategory = $filterModeCategory === group.field}
              <div class="space-y-1" class:bg-amber-50={isKeyboardCategory} class:rounded={isKeyboardCategory} class:p-2={isKeyboardCategory}>
                {#each group.values as facet, i}
                  <label
                    class="flex items-center gap-2 cursor-pointer hover:bg-gray-50 p-1 rounded text-sm"
                  >
                    {#if isKeyboardCategory}
                      <kbd class="{CODE_CLASSES.kbd} min-w-5 text-center">{getKeyboardHint(i)}</kbd>
                    {/if}
                    <input
                      type="checkbox"
                      checked={isFilterActive(group.field, facet.value)}
                      onchange={() => toggleFilter(group.field, facet.value)}
                      class={FORM_CLASSES.checkbox}
                    />
                    <span class="flex-1 capitalize">{facet.value}</span>
                    <span class="text-xs text-gray-400">{facet.count}</span>
                  </label>
                {/each}
              </div>
            {/each}
          </div>
        {/if}

        <!-- Circles Facets -->
        {#if circlesWithMembers.length > 0}
          {@const isKeyboardCategory = $filterModeCategory === 'circles'}
          <div class="pt-2 border-t border-gray-100" bind:this={circlesSectionRef}>
            <h4 class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
              {$i18n.t('facets.sections.circles')}
            </h4>
            <div class="space-y-1" class:bg-amber-50={isKeyboardCategory} class:rounded={isKeyboardCategory} class:p-2={isKeyboardCategory}>
              <!-- No Circle option -->
              <label
                class="flex items-center gap-2 cursor-pointer hover:bg-gray-50 p-1 rounded text-sm"
              >
                {#if isKeyboardCategory}
                  <kbd class="{CODE_CLASSES.kbd} min-w-5 text-center">1</kbd>
                {/if}
                <input
                  type="checkbox"
                  checked={isFilterActive('circles', 'no-circle')}
                  onchange={() => toggleFilter('circles', 'no-circle')}
                  class={FORM_CLASSES.checkbox}
                />
                <span class="flex-1 italic text-gray-500">No Circle</span>
              </label>
              {#each circlesWithMembers.slice(0, 26) as circle, i}
                <label
                  class="flex items-center gap-2 cursor-pointer hover:bg-gray-50 p-1 rounded text-sm"
                >
                  {#if isKeyboardCategory}
                    <kbd class="{CODE_CLASSES.kbd} min-w-5 text-center">{getKeyboardHint(i + 1)}</kbd>
                  {/if}
                  <input
                    type="checkbox"
                    checked={isFilterActive('circles', circle.value)}
                    onchange={() => toggleFilter('circles', circle.value)}
                    class={FORM_CLASSES.checkbox}
                  />
                  <CircleChip
                    circle={{ id: circle.value, name: circle.label, color: circle.color }}
                    size="sm"
                  />
                  <span class="text-xs text-gray-400 ml-auto">{circle.count}</span>
                </label>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    </Modal>
  {/if}

  <!-- Regular dropdown for non-keyboard mode -->
  {#if isOpen && hasFacets && !$isFilterModeActive}
    <div
      class="absolute left-0 top-full mt-2 w-72 bg-white rounded-lg shadow-xl border border-gray-200 z-(--z-popover) p-4 max-h-80 overflow-y-auto"
    >
      <!-- Location Facets -->
      {#if facets && facets.location.length > 0}
        <div class="mb-4">
          <h4 class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
            {$i18n.t('facets.sections.location')}
          </h4>
          {#each facets.location as group}
            <div class="mb-2">
              <span class="text-xs text-gray-400">{group.label}</span>
              <div class="mt-1 space-y-1 max-h-24 overflow-y-auto">
                {#each group.values.slice(0, 8) as facet, i}
                  <label
                    class="flex items-center gap-2 cursor-pointer hover:bg-gray-50 p-1 rounded text-sm"
                    data-shortcut="f {FILTER_CATEGORY_LABELS[group.field]?.key} {getKeyboardHint(i)}"
                  >
                    <input
                      type="checkbox"
                      checked={isFilterActive(group.field, facet.value)}
                      onchange={() => toggleFilter(group.field, facet.value)}
                      class={FORM_CLASSES.checkbox}
                    />
                    <span class="flex-1 truncate">{group.field === 'country' ? countryDisplayName(facet.value, $currentLanguage) : facet.value}</span>
                    <span class="text-xs text-gray-400">{facet.count}</span>
                  </label>
                {/each}
              </div>
            </div>
          {/each}
        </div>
      {/if}

      <!-- Professional Facets -->
      {#if facets && facets.professional.length > 0}
        <div class="mb-4 pt-2 border-t border-gray-100">
          <h4 class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
            {$i18n.t('facets.sections.professional')}
          </h4>
          {#each facets.professional as group}
            <div class="mb-2">
              <span class="text-xs text-gray-400">{group.label}</span>
              <div class="mt-1 space-y-1 max-h-24 overflow-y-auto">
                {#each group.values.slice(0, 8) as facet, i}
                  <label
                    class="flex items-center gap-2 cursor-pointer hover:bg-gray-50 p-1 rounded text-sm"
                    data-shortcut="f {FILTER_CATEGORY_LABELS[group.field]?.key} {getKeyboardHint(i)}"
                  >
                    <input
                      type="checkbox"
                      checked={isFilterActive(group.field, facet.value)}
                      onchange={() => toggleFilter(group.field, facet.value)}
                      class={FORM_CLASSES.checkbox}
                    />
                    <span class="flex-1 truncate">{group.field === 'country' ? countryDisplayName(facet.value, $currentLanguage) : facet.value}</span>
                    <span class="text-xs text-gray-400">{facet.count}</span>
                  </label>
                {/each}
              </div>
            </div>
          {/each}
        </div>
      {/if}

      <!-- Relationship Facets -->
      {#if facets && facets.relationship.length > 0}
        <div class="pt-2 border-t border-gray-100">
          <h4 class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
            {$i18n.t('facets.sections.relationship')}
          </h4>
          {#each facets.relationship as group}
            <div class="space-y-1">
              {#each group.values as facet, i}
                <label
                  class="flex items-center gap-2 cursor-pointer hover:bg-gray-50 p-1 rounded text-sm"
                  data-shortcut="f {FILTER_CATEGORY_LABELS[group.field]?.key} {getKeyboardHint(i)}"
                >
                  <input
                    type="checkbox"
                    checked={isFilterActive(group.field, facet.value)}
                    onchange={() => toggleFilter(group.field, facet.value)}
                    class={FORM_CLASSES.checkbox}
                  />
                  <span class="flex-1 capitalize">{facet.value}</span>
                  <span class="text-xs text-gray-400">{facet.count}</span>
                </label>
              {/each}
            </div>
          {/each}
        </div>
      {/if}

      <!-- Circles Facets -->
      {#if circlesWithMembers.length > 0}
        <div class="pt-2 border-t border-gray-100">
          <h4 class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
            {$i18n.t('facets.sections.circles')}
          </h4>
          <div class="space-y-1">
            <!-- No Circle option -->
            <label
              class="flex items-center gap-2 cursor-pointer hover:bg-gray-50 p-1 rounded text-sm"
              data-shortcut="f l 1"
            >
              <input
                type="checkbox"
                checked={isFilterActive('circles', 'no-circle')}
                onchange={() => toggleFilter('circles', 'no-circle')}
                class={FORM_CLASSES.checkbox}
              />
              <span class="flex-1 italic text-gray-500">No Circle</span>
            </label>
            {#each circlesWithMembers.slice(0, 8) as circle, i}
              <label
                class="flex items-center gap-2 cursor-pointer hover:bg-gray-50 p-1 rounded text-sm"
                data-shortcut="f l {getKeyboardHint(i + 1)}"
              >
                <input
                  type="checkbox"
                  checked={isFilterActive('circles', circle.value)}
                  onchange={() => toggleFilter('circles', circle.value)}
                  class={FORM_CLASSES.checkbox}
                />
                <CircleChip
                  circle={{ id: circle.value, name: circle.label, color: circle.color }}
                  size="sm"
                />
                <span class="text-xs text-gray-400 ml-auto">{circle.count}</span>
              </label>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  {/if}
</div>
