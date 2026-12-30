<script lang="ts">
import { CODE_CLASSES } from '$lib/components/ui/code-classes.js';
import { getKeyboardHint } from '$lib/utils/keyboard-hint.js';

interface Props {
  /** 0-based index of the item in the list */
  index: number;
  /** Whether open mode is currently active */
  isActive: boolean;
  /** Current letter prefix in open mode (null = no prefix yet) */
  prefix: string | null;
  /** Position variant: 'table-row' for left-aligned in table, 'card' for top-left overlay on card */
  variant?: 'table-row' | 'card';
  /** Colour of the badge; 'danger' marks a destructive mode (delete-by-key). */
  tone?: 'forest' | 'danger';
}

let { index, isActive, prefix, variant = 'table-row', tone = 'forest' }: Props = $props();

const positionClasses = {
  'table-row': '-left-6 top-1/2 -translate-y-1/2 min-w-5 h-5',
  card: '-left-1 -top-1 min-w-6 h-6',
} as const;

const toneClasses = {
  forest: 'bg-forest text-white',
  danger: 'bg-red-600 text-white',
} as const;

let keyHint = $derived(getKeyboardHint(index));

/** Before a letter is typed every hint shows; after it only the hints of that letter's group. */
function isHintVisible() {
  if (isActive === false || keyHint.length === 0) {
    return false;
  }
  return prefix === null || (keyHint.length === 2 && keyHint[0] === prefix);
}

let shouldShow = $derived.by(isHintVisible);
</script>

{#if shouldShow}
  <div
    class="{CODE_CLASSES.kbdBadge} absolute z-(--z-popover) {positionClasses[
      variant
    ]} {toneClasses[tone]}"
  >
    {keyHint}
  </div>
{/if}
