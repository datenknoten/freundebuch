import type { SubresourceDescriptor } from './types.js';

/** Build a menu entry from a descriptor, which already knows icon and event. */
export function addDetailOption(
  descriptor: SubresourceDescriptor,
  labelKey: string,
  shortcut?: string,
) {
  return {
    key: descriptor.key,
    icon: descriptor.icon,
    labelKey,
    event: descriptor.shortcutEvent,
    shortcut: shortcut ?? descriptor.addShortcut,
    shortcutLabel: descriptor.addShortcutLabel,
  };
}
