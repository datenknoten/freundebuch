import { editFormProps } from './edit-form-props.js';
import type { FormPropsContext, SubresourceItem } from './types.js';

/** The same, plus the "first entry is primary" default. */
export function primaryAwareFormProps<TItem extends SubresourceItem>(ctx: FormPropsContext<TItem>) {
  return {
    ...editFormProps(ctx),
    defaultPrimary: ctx.editingId === null && ctx.itemCount === 0,
  };
}
