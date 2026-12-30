import type { CollectiveRoleResponse } from '@freundebuch/shared/index.js';

export interface RoleRow {
  external_id: string;
  role_key: string;
  label: string;
  sort_order: number;
}

export function mapRole(row: RoleRow) {
  return {
    id: row.external_id,
    roleKey: row.role_key,
    label: row.label,
    sortOrder: row.sort_order,
  } satisfies CollectiveRoleResponse;
}
