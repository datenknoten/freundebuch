import Heart from 'svelte-heros-v2/Heart.svelte';
import { addDetailOption } from '$lib/components/subresources/add-detail-option.js';
import type { AddDetailOption, SubresourceDescriptor } from '$lib/components/subresources/types.js';
import type { FriendDescriptors } from './subresource-descriptors.js';

/**
 * Entries of the friend's "add detail" dropdown and mobile sheet, in display
 * order. Shortcut chords mirror FRIEND_DETAIL_ACTIONS in
 * `$lib/shortcuts/config.ts` ("a" + key). Relationships are listed too even
 * though they are not a descriptor-driven section — the menu is the entry
 * point for every detail a friend can gain.
 */
export function createFriendAddDetailOptions(
  descriptors: FriendDescriptors,
  collectiveDescriptor: SubresourceDescriptor,
) {
  const options: AddDetailOption[] = [
    addDetailOption(descriptors.phone, 'shortcuts.add.phone'),
    addDetailOption(descriptors.email, 'shortcuts.add.email'),
    addDetailOption(descriptors.address, 'shortcuts.add.address'),
    addDetailOption(descriptors.url, 'shortcuts.add.url'),
    addDetailOption(descriptors.date, 'shortcuts.add.date'),
    addDetailOption(descriptors.socialProfile, 'shortcuts.add.socialProfile'),
    addDetailOption(descriptors.circle, 'shortcuts.add.circle'),
    addDetailOption(collectiveDescriptor, 'shortcuts.add.collective'),
    addDetailOption(descriptors.professionalHistory, 'shortcuts.add.workExperience'),
    {
      key: 'relationship',
      icon: Heart,
      labelKey: 'shortcuts.add.relationship',
      event: 'shortcut:add-relationship',
      shortcut: 'a r',
      shortcutLabel: 'shortcuts.add.relationship',
    },
    addDetailOption(descriptors.note, 'shortcuts.add.note'),
  ];
  return options;
}
