<script lang="ts">
import { onMount } from 'svelte';
import Plus from 'svelte-heros-v2/Plus.svelte';
import UserPlus from 'svelte-heros-v2/UserPlus.svelte';
import type { MembershipDeactivateData } from '$lib/api/collective-members.js';
import { getAppContext } from '$lib/app-context.js';
import AddMemberForm from '$lib/components/collectives/AddMemberForm.svelte';
import MemberList from '$lib/components/collectives/MemberList.svelte';
import DetailEditModal from '$lib/components/friends/subresources/DetailEditModal.svelte';
import Button from '$lib/components/ui/Button.svelte';
import ConfirmDialog from '$lib/components/ui/ConfirmDialog.svelte';
import FormInput from '$lib/components/ui/FormInput.svelte';
import { HEADING_CLASSES } from '$lib/components/ui/heading-classes.js';
import Modal from '$lib/components/ui/Modal.svelte';
import { SURFACE_CLASSES } from '$lib/components/ui/surface-classes.js';
import { createI18n } from '$lib/i18n/create-i18n.js';
import { localToday } from '$lib/utils/local-today.js';
import type { CollectiveResponse } from '$shared';

const visibleMemberContactIds = getAppContext().stores.keyboardModes.members.visibleItems;

const i18n = createI18n();
const { logger, stores } = getAppContext();
const collectives = stores.collectives;

interface Props {
  collective: CollectiveResponse;
}

let { collective }: Props = $props();

// Member management
let shouldShowAddMember = $state(false);
let shouldShowDeactivateModal = $state(false);
let deactivatingMemberId = $state<string | null>(null);
let deactivateReason = $state('');
let deactivateDate = $state(localToday());

// Member removal confirmation (ConfirmDialog owns the in-flight state)
let removeConfirmMemberId = $state<string | null>(null);
let removeConfirmMemberName = $derived(
  collective.members.find((m) => m.id === removeConfirmMemberId)?.contact.displayName,
);

function syncVisibleMemberContactIds() {
  const activeMembers = collective.members.filter((m) => m.isActive);
  visibleMemberContactIds.set(activeMembers.map((m) => m.contact.id));
}

// Track visible member contact IDs for keyboard open mode
$effect(syncVisibleMemberContactIds);

// Reset modal state when the collective changes. The route can swap the
// collective prop without unmounting this component; a lingering add/deactivate
// modal would otherwise show stale member IDs and confirm against the new
// collective.id.
let activeCollectiveId: string | undefined;

function resetOnCollectiveChange() {
  const id = collective.id;
  if (activeCollectiveId !== undefined && id !== activeCollectiveId) {
    shouldShowAddMember = false;
    shouldShowDeactivateModal = false;
    deactivatingMemberId = null;
    deactivateReason = '';
    removeConfirmMemberId = null;
  }
  activeCollectiveId = id;
}

$effect(resetOnCollectiveChange);

async function handleAddMember(contactId: string, roleId: string, skipAutoRelationships?: boolean) {
  await collectives.addMember(collective.id, {
    friendId: contactId,
    roleId,
    shouldSkipAutoRelationships: skipAutoRelationships,
  });
  shouldShowAddMember = false;
}

function handleDeactivateClick(memberId: string) {
  deactivatingMemberId = memberId;
  deactivateReason = '';
  deactivateDate = localToday();
  shouldShowDeactivateModal = true;
}

function closeDeactivateModal() {
  shouldShowDeactivateModal = false;
  deactivatingMemberId = null;
}

async function handleDeactivateConfirm() {
  if (deactivatingMemberId === null) {
    return;
  }
  const trimmedReason = deactivateReason.trim();
  const input: MembershipDeactivateData = {
    reason: trimmedReason.length > 0 ? trimmedReason : null,
    inactiveDate: deactivateDate === '' ? null : deactivateDate,
  };
  try {
    await collectives.deactivateMember(collective.id, deactivatingMemberId, input);
    closeDeactivateModal();
  } catch (err) {
    logger.error({ err }, 'Failed to deactivate member');
  }
}

async function handleReactivate(memberId: string) {
  try {
    await collectives.reactivateMember(collective.id, memberId);
  } catch (err) {
    logger.error({ err }, 'Failed to reactivate member');
  }
}

function openRemoveConfirm(memberId: string) {
  removeConfirmMemberId = memberId;
}

// Rejections propagate to ConfirmDialog, which stays open and shows the reason.
async function handleRemoveConfirm() {
  const memberId = removeConfirmMemberId;
  if (memberId === null) {
    return;
  }
  await collectives.removeMember(collective.id, memberId);
}

function handleAddMemberShortcut() {
  shouldShowAddMember = true;
}

function unsubscribeAddMemberShortcut() {
  window.removeEventListener('shortcut:collective-add-member', handleAddMemberShortcut);
}

function subscribeAddMemberShortcut() {
  window.addEventListener('shortcut:collective-add-member', handleAddMemberShortcut);
  return unsubscribeAddMemberShortcut;
}

// Keyboard shortcut: open the add-member modal
onMount(subscribeAddMemberShortcut);
</script>

<section class="space-y-2">
  <div class={SURFACE_CLASSES.section}>
    <h2 class="{HEADING_CLASSES.section} flex items-center gap-2">
      <UserPlus class="w-5 h-5" strokeWidth="2" />
      {$i18n.t('collectives.detail.members')}
      <span class="text-sm font-body font-normal text-forest/70">({collective.activeMemberCount})</span>
    </h2>
    <Button
      variant="ghostAccent"
      size="xs"
      onclick={() => (shouldShowAddMember = true)}
      data-shortcut="a m"
      data-shortcut-label="shortcuts.add.member"
    >
      <Plus class="w-4 h-4" strokeWidth="2" />
      {$i18n.t('collectives.addMember.button')}
    </Button>
  </div>

  <MemberList
    members={collective.members}
    onDeactivate={handleDeactivateClick}
    onReactivate={handleReactivate}
    onRemove={openRemoveConfirm}
  />
</section>

<!-- Add Member modal -->
{#if shouldShowAddMember}
  <DetailEditModal
    title={$i18n.t('collectives.addMember.title')}
    subtitle={collective.name}
    onClose={() => (shouldShowAddMember = false)}
    footer={null}
    asForm={false}
  >
    <AddMemberForm
      collectiveId={collective.id}
      collectiveName={collective.name}
      roles={collective.type.roles}
      existingMemberContactIds={collective.members.map((m) => m.contact.id)}
      onAdd={handleAddMember}
      onCancel={() => (shouldShowAddMember = false)}
    />
  </DetailEditModal>
{/if}

<!-- Deactivate member modal: two fields, so a Modal rather than a ConfirmDialog -->
{#if shouldShowDeactivateModal}
  <Modal
    title={$i18n.t('collectives.deactivate.title')}
    size="md"
    onClose={closeDeactivateModal}
  >
    <p class="text-sm text-gray-600 font-body">
      {$i18n.t('collectives.deactivate.message')}
    </p>

    <div class="mt-4 space-y-4">
      <FormInput
        id="deactivate-reason"
        size="sm"
        label={$i18n.t('collectives.deactivate.reasonLabel')}
        optional
        optionalText={$i18n.t('collectives.form.optional')}
        bind:value={deactivateReason}
        placeholder={$i18n.t('collectives.deactivate.reasonPlaceholder')}
      />

      <FormInput
        id="deactivate-date"
        size="sm"
        type="date"
        label={$i18n.t('collectives.deactivate.dateLabel')}
        bind:value={deactivateDate}
      />
    </div>

    {#snippet footer()}
      <Button variant="secondary" size="sm" class="ml-auto" onclick={closeDeactivateModal}>
        {$i18n.t('collectives.form.cancel')}
      </Button>
      <Button variant="caution" size="sm" onclick={handleDeactivateConfirm}>
        {$i18n.t('collectives.deactivate.confirm')}
      </Button>
    {/snippet}
  </Modal>
{/if}

<!-- Remove member confirmation -->
{#if removeConfirmMemberId !== null}
  <ConfirmDialog
    title={$i18n.t('collectives.removeMember')}
    description={$i18n.t('collectives.removeMemberConfirm')}
    itemPreview={removeConfirmMemberName}
    confirmLabel={$i18n.t('common.remove')}
    onConfirm={handleRemoveConfirm}
    onClose={() => (removeConfirmMemberId = null)}
  />
{/if}
