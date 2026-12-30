<script lang="ts">
import type { Snippet } from 'svelte';
import PencilSquare from 'svelte-heros-v2/PencilSquare.svelte';
import Trash from 'svelte-heros-v2/Trash.svelte';
import { createI18n } from '$lib/i18n/create-i18n.js';

const i18n = createI18n();

interface Props {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  disabled?: boolean;
  children: Snippet;
}

let { onSwipeLeft, onSwipeRight, disabled = false, children }: Props = $props();

// Swipe thresholds from spec
const MIN_SWIPE = 50; // Minimum distance to reveal action
const FULL_SWIPE = 150; // Distance for auto-trigger
const RESISTANCE = 0.8; // Movement dampening

// Touch state
let startX = $state(0);
let startY = $state(0);
let swipeOffset = $state(0);
let isSwiping = $state(false);
let isHorizontalSwipe = $state<boolean | null>(null);
let hasTriggeredHaptic = $state(false);

function handleTouchStart(e: TouchEvent) {
  if (disabled === true) {
    return;
  }
  const touch = e.touches[0];
  if (touch === undefined) {
    return;
  }
  startX = touch.clientX;
  startY = touch.clientY;
  isSwiping = true;
  isHorizontalSwipe = null;
  hasTriggeredHaptic = false;
}

function handleTouchMove(e: TouchEvent) {
  if (isSwiping === false || disabled === true) {
    return;
  }

  const touch = e.touches[0];
  if (touch === undefined) {
    return;
  }
  const touchX = touch.clientX;
  const touchY = touch.clientY;
  const deltaX = touchX - startX;
  const deltaY = touchY - startY;

  // Determine if this is a horizontal or vertical swipe
  if (isHorizontalSwipe === null) {
    if (Math.abs(deltaX) > 10 || Math.abs(deltaY) > 10) {
      isHorizontalSwipe = Math.abs(deltaX) > Math.abs(deltaY);
    }
  }

  // Only handle horizontal swipes
  if (isHorizontalSwipe !== true) {
    return;
  }

  // Prevent vertical scrolling during horizontal swipe
  e.preventDefault();

  // Apply resistance (0.8x movement)
  swipeOffset = deltaX * RESISTANCE;

  // Trigger haptic feedback at threshold crossing
  if (Math.abs(swipeOffset) >= MIN_SWIPE && hasTriggeredHaptic === false) {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }
    hasTriggeredHaptic = true;
  }
}

function handleTouchEnd() {
  if (isSwiping === false || disabled === true) {
    return;
  }
  isSwiping = false;

  const finalOffset = swipeOffset;

  if (finalOffset < -FULL_SWIPE && onSwipeLeft !== undefined) {
    // Full swipe left - trigger delete
    onSwipeLeft();
  } else if (finalOffset > FULL_SWIPE && onSwipeRight !== undefined) {
    // Full swipe right - trigger edit
    onSwipeRight();
  }

  // Snap back to center
  swipeOffset = 0;
  isHorizontalSwipe = null;
}

function handleTouchCancel() {
  isSwiping = false;
  swipeOffset = 0;
  isHorizontalSwipe = null;
}

// Calculate action visibility based on swipe offset
let shouldShowDeleteAction = $derived(swipeOffset < -MIN_SWIPE);
let shouldShowEditAction = $derived(swipeOffset > MIN_SWIPE);
let deleteScale = $derived(Math.min(1, Math.abs(swipeOffset) / FULL_SWIPE));
let editScale = $derived(Math.min(1, swipeOffset / FULL_SWIPE));
</script>

<div class="relative overflow-hidden touch-pan-y">
  <!-- Delete action (revealed on swipe left) -->
  <div
    class="absolute inset-y-0 right-0 w-24 bg-red-500 flex items-center justify-center
           transition-opacity duration-150"
    class:opacity-100={shouldShowDeleteAction}
    class:opacity-0={!shouldShowDeleteAction}
    style="transform: scale({0.8 + deleteScale * 0.2})"
  >
    <div class="text-white flex flex-col items-center gap-1">
      <Trash class="w-5 h-5" strokeWidth="2" />
      <span class="text-xs font-semibold">{$i18n.t('common.delete')}</span>
    </div>
  </div>

  <!-- Edit action (revealed on swipe right) -->
  <div
    class="absolute inset-y-0 left-0 w-24 bg-forest flex items-center justify-center
           transition-opacity duration-150"
    class:opacity-100={shouldShowEditAction}
    class:opacity-0={!shouldShowEditAction}
    style="transform: scale({0.8 + editScale * 0.2})"
  >
    <div class="text-white flex flex-col items-center gap-1">
      <PencilSquare class="w-5 h-5" strokeWidth="2" />
      <span class="text-xs font-semibold">{$i18n.t('common.edit')}</span>
    </div>
  </div>

  <!-- Main content (slides with swipe) -->
  <div
    class="relative bg-white"
    style="transform: translateX({swipeOffset}px); transition: {isSwiping
      ? 'none'
      : 'transform 200ms ease-out'}"
    ontouchstart={handleTouchStart}
    ontouchmove={handleTouchMove}
    ontouchend={handleTouchEnd}
    ontouchcancel={handleTouchCancel}
  >
    {@render children()}
  </div>
</div>
