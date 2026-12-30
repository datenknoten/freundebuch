<script lang="ts">
import XMark from 'svelte-heros-v2/XMark.svelte';
import { getAppContext } from '$lib/app-context.js';
import CircleChip from '$lib/components/circles/CircleChip.svelte';
import { CHIP_CLASSES } from '$lib/components/ui/chip-classes.js';
import { FOCUS_RING } from '$lib/components/ui/focus-ring.js';
import { createI18n } from '$lib/i18n/create-i18n.js';
import {
  type ArrayFacetField,
  countryDisplayName,
  type FacetFilters,
  isArrayFacetField,
} from '$shared';

const currentLanguage = getAppContext().stores.locale.currentLanguage;

const i18n = createI18n();
const circlesById = getAppContext().stores.circles.byId;

interface Props {
  filters: FacetFilters;
  onRemove: (field: ArrayFacetField, value: string) => void;
  onClearAll: () => void;
}

let { filters, onRemove, onClearAll }: Props = $props();

// Field display labels for array-type facet fields - mapped to translation keys
const fieldLabelKeys: Record<ArrayFacetField, string> = {
  country: 'facets.fields.country',
  city: 'facets.fields.city',
  organization: 'facets.fields.organization',
  job_title: 'facets.fields.jobTitle',
  department: 'facets.fields.department',
  relationship_category: 'facets.fields.relationshipCategory',
  circles: 'facets.fields.circles',
};

function getChips(t: typeof $i18n.t, language: string) {
  const result: Array<{ field: ArrayFacetField; value: string; label: string }> = [];

  for (const [field, values] of Object.entries(filters)) {
    const facetField = field as keyof FacetFilters;
    if (
      isArrayFacetField(facetField) === true &&
      Array.isArray(values) === true &&
      values.length > 0
    ) {
      for (const value of values) {
        result.push({
          field: facetField,
          value,
          label: `${t(fieldLabelKeys[facetField])}: ${facetField === 'country' ? countryDisplayName(value, language) : value}`,
        });
      }
    }
  }
  return result;
}

let chips = $derived(getChips($i18n.t, $currentLanguage));
let hasFilters = $derived(chips.length > 0);
</script>

{#if hasFilters}
  <div class="flex flex-wrap gap-2 items-center">
    {#each chips as chip (chip.field + chip.value)}
      {#if chip.field === 'circles' && chip.value !== 'no-circle'}
        {@const circle = $circlesById.get(chip.value)}
        {#if circle}
          <CircleChip
            {circle}
            size="sm"
            removable
            onremove={() => onRemove(chip.field, chip.value)}
          />
        {:else}
          <!-- Fallback if circle not found in store -->
          <button
            type="button"
            onclick={() => onRemove(chip.field, chip.value)}
            class="{CHIP_CLASSES.base} {CHIP_CLASSES.tint} hover:bg-forest/20 transition-colors {FOCUS_RING}"
          >
            <span>{$i18n.t('facets.circleChip', { name: chip.value })}</span>
            <XMark class="w-4 h-4" strokeWidth="2" />
          </button>
        {/if}
      {:else}
        <button
          type="button"
          onclick={() => onRemove(chip.field, chip.value)}
          class="{CHIP_CLASSES.base} {CHIP_CLASSES.tint} hover:bg-forest/20 transition-colors {FOCUS_RING}"
        >
          <span>{chip.label}</span>
          <XMark class="w-4 h-4" strokeWidth="2" />
        </button>
      {/if}
    {/each}
    <button
      type="button"
      onclick={onClearAll}
      class="text-sm text-gray-500 hover:text-gray-700 underline {FOCUS_RING}"
    >
      {$i18n.t('globalSearch.clearAll')}
    </button>
  </div>
{/if}
