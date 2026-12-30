import type { FormPropsContext, SubresourceItem } from './types.js';

/** `initialData` + `disabled`, the props every simple edit form takes. */
export function editFormProps<TItem extends SubresourceItem>({
  editingData,
  isLoading,
}: FormPropsContext<TItem>) {
  return { initialData: editingData ?? undefined, disabled: isLoading };
}
