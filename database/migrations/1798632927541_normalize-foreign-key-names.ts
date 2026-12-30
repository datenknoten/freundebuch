import type { MigrationBuilder } from 'node-pg-migrate';

/** `[table, old name, fk_<table>_<column>]` for every foreign key that PostgreSQL named. */
const FOREIGN_KEYS = [
  ['auth.app_passwords', 'app_passwords_user_id_fkey', 'fk_app_passwords_user_id'],
  [
    'collectives.collective_addresses',
    'collective_addresses_collective_id_fkey',
    'fk_collective_addresses_collective_id',
  ],
  [
    'collectives.collective_circle_memberships',
    'collective_circle_memberships_circle_id_fkey',
    'fk_collective_circle_memberships_circle_id',
  ],
  [
    'collectives.collective_circle_memberships',
    'collective_circle_memberships_collective_id_fkey',
    'fk_collective_circle_memberships_collective_id',
  ],
  [
    'collectives.collective_emails',
    'collective_emails_collective_id_fkey',
    'fk_collective_emails_collective_id',
  ],
  [
    'collectives.collective_memberships',
    'collective_memberships_collective_id_fkey',
    'fk_collective_memberships_collective_id',
  ],
  [
    'collectives.collective_memberships',
    'collective_memberships_contact_id_fkey',
    'fk_collective_memberships_friend_id',
  ],
  [
    'collectives.collective_memberships',
    'collective_memberships_role_id_fkey',
    'fk_collective_memberships_role_id',
  ],
  [
    'collectives.collective_phones',
    'collective_phones_collective_id_fkey',
    'fk_collective_phones_collective_id',
  ],
  [
    'collectives.collective_relationship_rules',
    'collective_relationship_rules_collective_type_id_fkey',
    'fk_collective_relationship_rules_collective_type_id',
  ],
  [
    'collectives.collective_relationship_rules',
    'collective_relationship_rules_existing_member_role_id_fkey',
    'fk_collective_relationship_rules_existing_member_role_id',
  ],
  [
    'collectives.collective_relationship_rules',
    'collective_relationship_rules_new_member_role_id_fkey',
    'fk_collective_relationship_rules_new_member_role_id',
  ],
  [
    'collectives.collective_relationship_rules',
    'collective_relationship_rules_relationship_type_id_fkey',
    'fk_collective_relationship_rules_relationship_type_id',
  ],
  [
    'collectives.collective_roles',
    'collective_roles_collective_type_id_fkey',
    'fk_collective_roles_collective_type_id',
  ],
  ['collectives.collective_types', 'collective_types_user_id_fkey', 'fk_collective_types_user_id'],
  [
    'collectives.collective_urls',
    'collective_urls_collective_id_fkey',
    'fk_collective_urls_collective_id',
  ],
  [
    'collectives.collectives',
    'collectives_collective_type_id_fkey',
    'fk_collectives_collective_type_id',
  ],
  ['collectives.collectives', 'collectives_user_id_fkey', 'fk_collectives_user_id'],
  [
    'encounters.encounter_friends',
    'encounter_friends_encounter_id_fkey',
    'fk_encounter_friends_encounter_id',
  ],
  [
    'encounters.encounter_friends',
    'encounter_friends_friend_id_fkey',
    'fk_encounter_friends_friend_id',
  ],
  [
    'encounters.encounters',
    'encounters_location_address_id_fkey',
    'fk_encounters_location_address_id',
  ],
  ['encounters.encounters', 'encounters_user_id_fkey', 'fk_encounters_user_id'],
  ['friends.circles', 'circles_parent_circle_id_fkey', 'fk_circles_parent_circle_id'],
  ['friends.circles', 'circles_user_id_fkey', 'fk_circles_user_id'],
  [
    'friends.friend_addresses',
    'contact_addresses_contact_id_fkey',
    'fk_friend_addresses_friend_id',
  ],
  ['friends.friend_changes', 'contact_changes_user_id_fkey', 'fk_friend_changes_user_id'],
  [
    'friends.friend_changes_pruned',
    'friend_changes_pruned_user_id_fkey',
    'fk_friend_changes_pruned_user_id',
  ],
  ['friends.friend_circles', 'friend_circles_circle_id_fkey', 'fk_friend_circles_circle_id'],
  ['friends.friend_circles', 'friend_circles_friend_id_fkey', 'fk_friend_circles_friend_id'],
  ['friends.friend_dates', 'contact_dates_contact_id_fkey', 'fk_friend_dates_friend_id'],
  ['friends.friend_emails', 'contact_emails_contact_id_fkey', 'fk_friend_emails_friend_id'],
  ['friends.friend_met_info', 'contact_met_info_contact_id_fkey', 'fk_friend_met_info_friend_id'],
  ['friends.friend_phones', 'contact_phones_contact_id_fkey', 'fk_friend_phones_friend_id'],
  [
    'friends.friend_professional_history',
    'friend_professional_history_friend_id_fkey',
    'fk_friend_professional_history_friend_id',
  ],
  [
    'friends.friend_relationships',
    'contact_relationships_contact_id_fkey',
    'fk_friend_relationships_friend_id',
  ],
  [
    'friends.friend_relationships',
    'contact_relationships_related_contact_id_fkey',
    'fk_friend_relationships_related_friend_id',
  ],
  [
    'friends.friend_relationships',
    'contact_relationships_relationship_type_id_fkey',
    'fk_friend_relationships_relationship_type_id',
  ],
  [
    'friends.friend_relationships',
    'friend_relationships_source_membership_id_fkey',
    'fk_friend_relationships_source_membership_id',
  ],
  [
    'friends.friend_social_profiles',
    'contact_social_profiles_contact_id_fkey',
    'fk_friend_social_profiles_friend_id',
  ],
  ['friends.friend_urls', 'contact_urls_contact_id_fkey', 'fk_friend_urls_friend_id'],
  ['friends.friends', 'contacts_user_id_fkey', 'fk_friends_user_id'],
  ['friends.relationship_types', 'fk_inverse_type', 'fk_relationship_types_inverse_type_id'],
  ['friends.search_history', 'search_history_user_id_fkey', 'fk_search_history_user_id'],
  ['geodata.addresses', 'fk_addresses_import_batch', 'fk_addresses_import_batch_id'],
  [
    'system.notification_channels',
    'notification_channels_user_id_fkey',
    'fk_notification_channels_user_id',
  ],
] as const;

export async function up(pgm: MigrationBuilder) {
  for (const [table, oldName, newName] of FOREIGN_KEYS) {
    pgm.sql(`ALTER TABLE ${table} RENAME CONSTRAINT ${oldName} TO ${newName}`);
  }
}

export async function down(pgm: MigrationBuilder) {
  for (const [table, oldName, newName] of FOREIGN_KEYS) {
    pgm.sql(`ALTER TABLE ${table} RENAME CONSTRAINT ${newName} TO ${oldName}`);
  }
}
