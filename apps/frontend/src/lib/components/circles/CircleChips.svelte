<script lang="ts">
import CircleChip from '$lib/components/circles/CircleChip.svelte';
import { CHIP_CLASSES } from '$lib/components/ui/chip-classes.js';
import { FOCUS_RING } from '$lib/components/ui/focus-ring.js';
import { createI18n } from '$lib/i18n/create-i18n.js';
import type { CircleSummaryResponse } from '$shared';

const i18n = createI18n();

interface Props {
  circles: CircleSummaryResponse[];
  /** Size variant for all chips */
  size?: 'sm' | 'md';
  /** Maximum number of chips to show before collapsing */
  maxVisible?: number;
  /** Whether chips are removable */
  removable?: boolean;
  /** Handler for removing a circle */
  onremove?: (circleId: string) => void;
}

let { circles, size = 'sm', maxVisible = 3, removable = false, onremove }: Props = $props();

let visibleCircles = $derived(circles.slice(0, maxVisible));
let hiddenCount = $derived(Math.max(0, circles.length - maxVisible));
let isShowingAll = $state<boolean>(false);

let displayCircles = $derived(isShowingAll === true ? circles : visibleCircles);
</script>

{#if circles.length > 0}
  <div class="flex flex-wrap items-center gap-1">
    {#each displayCircles as circle (circle.id)}
      <CircleChip
        {circle}
        {size}
        {removable}
        onremove={onremove ? () => onremove?.(circle.id) : undefined}
      />
    {/each}

    {#if hiddenCount > 0 && !isShowingAll}
      <button
        type="button"
        class="{CHIP_CLASSES.base} {CHIP_CLASSES.neutral} hover:bg-gray-200 transition-colors {FOCUS_RING}"
        onclick={() => (isShowingAll = true)}
      >
        {$i18n.t('common.showMore', { count: hiddenCount })}
      </button>
    {:else if isShowingAll && hiddenCount > 0}
      <button
        type="button"
        class="{CHIP_CLASSES.base} {CHIP_CLASSES.neutral} hover:bg-gray-200 transition-colors {FOCUS_RING}"
        onclick={() => (isShowingAll = false)}
      >
        {$i18n.t('common.showLess')}
      </button>
    {/if}
  </div>
{/if}
