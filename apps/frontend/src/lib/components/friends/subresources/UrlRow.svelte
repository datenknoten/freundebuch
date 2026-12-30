<script lang="ts">
import SubresourceRow from '$lib/components/friends/subresources/SubresourceRow.svelte';
import { createI18n } from '$lib/i18n/create-i18n.js';
import { toSafeExternalHref } from '$lib/utils/to-safe-external-href.js';
import type { UrlResponse, UrlType } from '$shared';

interface Props {
  url: UrlResponse;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting?: boolean;
  /** Keyboard chord that opens this link (e.g. "o 3"), shown as a hint on click */
  shortcutHint?: string;
}

let { url, onEdit, onDelete, isDeleting = false, shortcutHint }: Props = $props();

const i18n = createI18n();

function urlTypeLabel(type: UrlType) {
  return $i18n.t(`subresources.url.types.${type}`);
}

function formatUrl(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname + (parsed.pathname !== '/' ? parsed.pathname : '');
  } catch {
    return rawUrl;
  }
}

// Only http(s) URLs become links; anything else (e.g. a javascript: URL from
// a synced vCard) is shown as text.
const href = $derived(toSafeExternalHref(url.url));
</script>

<SubresourceRow
  {onEdit}
  {onDelete}
  {isDeleting}
  editLabel={$i18n.t('subresources.url.editAria')}
  deleteLabel={$i18n.t('subresources.url.deleteAria')}
>
  <div class="flex-1 min-w-0">
    {#if href !== undefined}
      <a
        {href}
        target="_blank"
        rel="noopener noreferrer"
        class="text-forest font-body font-semibold hover:text-forest-light truncate block"
        data-shortcut={shortcutHint}
        data-shortcut-label={shortcutHint ? 'shortcuts.panels.openLink' : undefined}
      >
        {formatUrl(url.url)}
      </a>
    {:else}
      <span class="text-gray-900 font-body font-semibold truncate block">
        {url.url}
      </span>
    {/if}
    <span class="text-sm text-gray-500 block sm:inline sm:ml-2">
      {urlTypeLabel(url.urlType)}
      {#if url.label} - {url.label}{/if}
    </span>
  </div>
</SubresourceRow>
