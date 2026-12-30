<script lang="ts">
import { onMount } from 'svelte';
import Plus from 'svelte-heros-v2/Plus.svelte';
import Users from 'svelte-heros-v2/Users.svelte';
import type { RelationshipCreateData } from '$lib/api/friend-details.js';
import { getAppContext } from '$lib/app-context.js';
import FriendAvatar from '$lib/components/friends/FriendAvatar.svelte';
import DetailActions from '$lib/components/friends/subresources/DetailActions.svelte';
import DetailEditModal from '$lib/components/friends/subresources/DetailEditModal.svelte';
import RelationshipEditForm from '$lib/components/friends/subresources/RelationshipEditForm.svelte';
import KeyboardHintBadge from '$lib/components/KeyboardHintBadge.svelte';
import Button from '$lib/components/ui/Button.svelte';
import ConfirmDialog from '$lib/components/ui/ConfirmDialog.svelte';
import { FORM_CLASSES } from '$lib/components/ui/form-classes.js';
import { HEADING_CLASSES } from '$lib/components/ui/heading-classes.js';
import { SURFACE_CLASSES } from '$lib/components/ui/surface-classes.js';
import { createI18n } from '$lib/i18n/create-i18n.js';
import { getKeyboardHint } from '$lib/utils/keyboard-hint.js';
import {
  RELATIONSHIP_CATEGORIES,
  RELATIONSHIP_CATEGORY_STYLE,
} from '$lib/utils/relationship-categories.js';
import type { RelationshipCategory, RelationshipResponse } from '$shared';

const { stores } = getAppContext();
const friends = stores.friends;
const keyboardModes = stores.keyboardModes;
const isOpenFriendLinkModeActive = keyboardModes.friendLinks.isActive;
const openFriendLinkModePrefix = keyboardModes.friendLinks.prefix;

const i18n = createI18n();

interface Props {
  /** Friend ID */
  friendId: string;
  /** Array of relationships */
  relationships: RelationshipResponse[];
  /** Starting link index for keyboard hint badges (undefined = no badges) */
  linkStartIndex?: number;
  /** IDs of friends already related (to visually indicate in add form) */
  existingRelationshipFriendIds?: string[];
}

let {
  friendId,
  relationships,
  linkStartIndex,
  existingRelationshipFriendIds = [],
}: Props = $props();

let editingRelationshipId = $state<string | null>(null);
let editNotes = $state('');
let isDeleting = $state<string | null>(null);
let isSavingNotes = $state(false);
let deleteConfirmId = $state<string | null>(null);
let deleteConfirmName = $state('');

// Add relationship modal state
let isAddingRelationship = $state(false);
let isAddLoading = $state(false);
let addError = $state<string | null>(null);
let isDirty = $state(false);
let relationshipFormRef = $state<{
  getData: () => RelationshipCreateData;
  isValid: () => boolean;
} | null>(null);

function groupRelationships() {
  const groups: Record<RelationshipCategory, RelationshipResponse[]> = {
    family: [],
    professional: [],
    social: [],
  };

  for (const rel of relationships) {
    groups[rel.relationshipCategory].push(rel);
  }

  return groups;
}

// Map relationship IDs to their flat badge index (family → professional → social order)
function buildBadgeIndex() {
  if (linkStartIndex === undefined) {
    return new Map<string, number>();
  }
  const map = new Map<string, number>();
  let counter = 0;
  for (const category of RELATIONSHIP_CATEGORIES) {
    for (const rel of groupedRelationships[category]) {
      map.set(rel.id, linkStartIndex + counter);
      counter++;
    }
  }
  return map;
}

const groupedRelationships = $derived.by(groupRelationships);
let relationshipBadgeIndex = $derived.by(buildBadgeIndex);

function startEditing(relationship: RelationshipResponse) {
  editingRelationshipId = relationship.id;
  editNotes = relationship.notes ?? '';
}

function cancelEditing() {
  editingRelationshipId = null;
  editNotes = '';
}

async function saveNotes(relationshipId: string) {
  isSavingNotes = true;
  try {
    const trimmedNotes = editNotes.trim();
    await friends.updateRelationship(friendId, relationshipId, {
      notes: trimmedNotes === '' ? undefined : trimmedNotes,
    });
    editingRelationshipId = null;
    editNotes = '';
  } catch {
    // Error is handled by the store
  } finally {
    isSavingNotes = false;
  }
}

function openDeleteConfirm(relationshipId: string, name: string) {
  deleteConfirmId = relationshipId;
  deleteConfirmName = name;
}

function closeDeleteConfirm() {
  deleteConfirmId = null;
  deleteConfirmName = '';
}

async function handleDelete() {
  if (deleteConfirmId === null) {
    return;
  }
  isDeleting = deleteConfirmId;
  try {
    await friends.deleteRelationship(friendId, deleteConfirmId);
  } finally {
    isDeleting = null;
  }
}

// Add relationship handlers
function openAddRelationship() {
  isAddingRelationship = true;
  addError = null;
  isDirty = false;
}

function closeAddRelationship() {
  isAddingRelationship = false;
  addError = null;
  isDirty = false;
  isAddLoading = false;
}

async function handleAddRelationship() {
  if (relationshipFormRef === null) {
    return;
  }
  if (relationshipFormRef.isValid() === false) {
    return;
  }
  isAddLoading = true;
  addError = null;

  try {
    const data = relationshipFormRef.getData();
    await friends.addRelationship(friendId, data);
    closeAddRelationship();
  } catch (err) {
    addError = err instanceof Error ? err.message : $i18n.t('subresources.common.failedToSave');
    isAddLoading = false;
  }
}

function listenForAddShortcut() {
  function handleAddRelationshipEvent() {
    openAddRelationship();
  }
  window.addEventListener('shortcut:add-relationship', handleAddRelationshipEvent);
  return function removeAddShortcutListener() {
    window.removeEventListener('shortcut:add-relationship', handleAddRelationshipEvent);
  };
}

onMount(listenForAddShortcut);
</script>

{#if relationships.length > 0}
<section class="space-y-2">
  <div class={SURFACE_CLASSES.section}>
    <h2 class="{HEADING_CLASSES.section} flex items-center gap-2">
      <Users class="w-5 h-5" strokeWidth="2" />
      {$i18n.t('relationshipSection.relationships')}
    </h2>
    <div class="hidden sm:block">
      <Button variant="ghostAccent" size="xs" onclick={openAddRelationship}>
        <Plus class="w-4 h-4" strokeWidth="2" />
        {$i18n.t('relationshipSection.addRelationship')}
      </Button>
    </div>
  </div>

  <div class="space-y-4">
    {#each RELATIONSHIP_CATEGORIES as category}
      {@const rels = groupedRelationships[category]}
      {#if rels.length > 0}
        <div class="space-y-2">
          <h4 class="text-sm font-body font-semibold {RELATIONSHIP_CATEGORY_STYLE[category].textColor}">
            {$i18n.t(RELATIONSHIP_CATEGORY_STYLE[category].labelKey)}
          </h4>

          <div class="space-y-2">
            {#each rels as relationship}
              <div class="relative">
              {#if linkStartIndex !== undefined && relationshipBadgeIndex.has(relationship.id)}
                <KeyboardHintBadge index={relationshipBadgeIndex.get(relationship.id) ?? 0} isActive={$isOpenFriendLinkModeActive} prefix={$openFriendLinkModePrefix} />
              {/if}
              <div class="group flex items-start gap-3 p-3 {RELATIONSHIP_CATEGORY_STYLE[category].bgColor} rounded-lg">
                <a
                  href="/friends/{relationship.relatedFriendId}"
                  class="flex-shrink-0 hover:opacity-80 transition-opacity"
                >
                  <FriendAvatar
                    displayName={relationship.relatedFriendDisplayName}
                    photoUrl={relationship.relatedFriendPhotoThumbnailUrl}
                    size="sm"
                  />
                </a>

                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-2">
                    <a
                      href="/friends/{relationship.relatedFriendId}"
                      class="font-body text-sm font-medium text-gray-900 hover:text-forest transition-colors truncate"
                      data-shortcut={relationshipBadgeIndex.has(relationship.id)
                        ? `o ${getKeyboardHint(relationshipBadgeIndex.get(relationship.id) ?? 0)}`
                        : undefined}
                      data-shortcut-label={relationshipBadgeIndex.has(relationship.id)
                        ? 'shortcuts.panels.openLink'
                        : undefined}
                    >
                      {relationship.relatedFriendDisplayName}
                    </a>
                    <span class="text-xs text-gray-500 font-body">
                      ({relationship.relationshipTypeLabel})
                    </span>
                  </div>

                  {#if editingRelationshipId === relationship.id}
                    <div class="mt-2 space-y-2">
                      <textarea
                        bind:value={editNotes}
                        rows="2"
                        disabled={isSavingNotes}
                        class={FORM_CLASSES.inputSm}
                        placeholder={$i18n.t('relationshipSection.addNotes')}
                      ></textarea>
                      <div class="flex gap-2">
                        <Button
                          size="xs"
                          loading={isSavingNotes}
                          onclick={() => saveNotes(relationship.id)}
                        >
                          {$i18n.t('relationshipSection.save')}
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          disabled={isSavingNotes}
                          onclick={cancelEditing}
                        >
                          {$i18n.t('relationshipSection.cancel')}
                        </Button>
                      </div>
                    </div>
                  {:else if relationship.notes}
                    <p class="text-sm text-gray-600 font-body mt-1">{relationship.notes}</p>
                  {/if}
                </div>

                <DetailActions
                  onEdit={() => startEditing(relationship)}
                  onDelete={() =>
                    openDeleteConfirm(relationship.id, relationship.relatedFriendDisplayName)}
                  isDeleting={isDeleting === relationship.id}
                  editLabel={$i18n.t('aria.editNotes')}
                  deleteLabel={$i18n.t('aria.removeRelationship')}
                />
              </div>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    {/each}
  </div>
</section>
{/if}

{#if isAddingRelationship}
  <DetailEditModal
    title="{$i18n.t('friendDetail.modal.add')} {$i18n.t('relationshipSection.relationship')}"
    isLoading={isAddLoading}
    error={addError}
    {isDirty}
    onSave={handleAddRelationship}
    onClose={closeAddRelationship}
  >
    <RelationshipEditForm
      bind:this={relationshipFormRef}
      {friendId}
      {existingRelationshipFriendIds}
      disabled={isAddLoading}
      onchange={() => isDirty = true}
    />
  </DetailEditModal>
{/if}

{#if deleteConfirmId !== null}
  <ConfirmDialog
    title={$i18n.t('relationshipSection.removeTitle')}
    description={$i18n.t('relationshipSection.confirmRemove')}
    itemPreview={deleteConfirmName}
    confirmLabel={$i18n.t('common.remove')}
    onConfirm={handleDelete}
    onClose={closeDeleteConfirm}
  />
{/if}
