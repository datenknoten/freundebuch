import type { AuthoredDescriptor, SubresourceDescriptor, SubresourceItem } from './types.js';

/**
 * Register a descriptor. The argument is checked against the concrete item and
 * input types; the result is the erased shape the section renders, because the
 * section cannot know which type it is driving. This is the only place the two
 * views are bridged.
 */
export function defineDescriptor<TItem extends SubresourceItem, TInput>(
  descriptor: AuthoredDescriptor<TItem, TInput>,
) {
  return descriptor as unknown as SubresourceDescriptor;
}
