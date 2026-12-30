<script lang="ts">
import SubresourceRow from '$lib/components/friends/subresources/SubresourceRow.svelte';
import { CHIP_CLASSES } from '$lib/components/ui/chip-classes.js';
import { createI18n } from '$lib/i18n/create-i18n.js';
import type { PhoneResponse, PhoneType } from '$shared';

interface Props {
  phone: PhoneResponse;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting?: boolean;
  /** Keyboard chord that opens this link (e.g. "o 3"), shown as a hint on click */
  shortcutHint?: string;
}

let { phone, onEdit, onDelete, isDeleting = false, shortcutHint }: Props = $props();

const i18n = createI18n();

function phoneTypeLabel(type: PhoneType) {
  return $i18n.t(`subresources.phone.types.${type}`);
}
</script>

<SubresourceRow
  {onEdit}
  {onDelete}
  {isDeleting}
  editLabel={$i18n.t('subresources.phone.editAria')}
  deleteLabel={$i18n.t('subresources.phone.deleteAria')}
>
  <div class="flex-1 min-w-0">
    <a
      href="tel:{phone.phoneNumber}"
      class="text-forest font-body font-semibold hover:text-forest-light"
      data-shortcut={shortcutHint}
      data-shortcut-label={shortcutHint ? 'shortcuts.panels.openLink' : undefined}
    >
      {phone.phoneNumber}
    </a>
    <span class="text-sm text-gray-500 block sm:inline sm:ml-2">
      {phoneTypeLabel(phone.phoneType)}
      {#if phone.label} - {phone.label}{/if}
      {#if phone.isPrimary}
        <span class="ml-1 {CHIP_CLASSES.base} {CHIP_CLASSES.forest}">
          {$i18n.t('subresources.common.primary')}
        </span>
      {/if}
    </span>
  </div>
</SubresourceRow>
