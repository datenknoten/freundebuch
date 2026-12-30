import { flushSync } from 'svelte';

/**
 * Open a modal or view from a tap/click handler so that its auto-focused input
 * claims the on-screen keyboard. `open` makes the state change (e.g. sets the
 * flag the modal is rendered on); the pending update is then flushed
 * synchronously, still inside the gesture.
 *
 * Call this only from event handlers. Svelte does not allow a synchronous
 * flush from inside an effect (`onMount`, `$effect`), and non-gesture callers
 * (keyboard shortcuts, auto-open on navigation) have no keyboard to claim
 * anyway — they can set the state directly.
 */
export function openWithKeyboard(open: () => void) {
  open();
  flushSync();
}
