import BuildingOffice from 'svelte-heros-v2/BuildingOffice.svelte';
import type { CollectiveMembersApi } from '$lib/api/collective-members.js';
import AddToCollectiveModal from '$lib/components/friends/subresources/AddToCollectiveModal.svelte';
import CollectiveRow from '$lib/components/friends/subresources/CollectiveRow.svelte';
import { defineDescriptor } from '$lib/components/subresources/define-descriptor.js';
import type { ContactCollectiveSummaryResponse } from '$shared';

export interface CollectiveDescriptorOptions {
  collectiveMembersApi: CollectiveMembersApi;
  /** Called after a membership was removed, so the page refetches the friend's collectives. */
  onChanged: () => void;
}

/**
 * Joining a collective needs the collective *and* a role, so this descriptor
 * swaps the generic edit modal for `AddToCollectiveModal`. Leaving is a
 * membership deletion on the collective, not on the friend, which is why
 * `remove` reads `membershipId` off the row's item.
 */
export function createCollectiveDescriptor(options: CollectiveDescriptorOptions) {
  const { collectiveMembersApi, onChanged } = options;
  return defineDescriptor<ContactCollectiveSummaryResponse, never>({
    key: 'collective',
    shortcutEvent: 'shortcut:add-collective',
    icon: BuildingOffice,
    sectionTitleKey: 'friendDetail.sections.collectives',
    addLabelKey: 'friendDetail.actions.addCollective',
    addShortcut: 'a o',
    addShortcutLabel: 'shortcuts.add.collective',
    editable: false,
    async remove(_friendId, item) {
      await collectiveMembersApi.removeMember(item.id, item.membershipId);
      onChanged();
    },
    AddComponent: AddToCollectiveModal,
    addProps({ ownerId, ownerName, items }) {
      return {
        friendId: ownerId,
        friendDisplayName: ownerName,
        existingCollectiveIds: items.map((item) => item.id),
        onSuccess: onChanged,
      };
    },
    RowComponent: CollectiveRow,
    rowProps(item) {
      return { collective: item };
    },
    deleteName(item) {
      return item.name;
    },
    deleteTitleKey: 'friendDetail.modal.removeFromCollectiveTitle',
    deleteDescriptionKey: 'friendDetail.modal.confirmRemoveCollective',
  });
}
