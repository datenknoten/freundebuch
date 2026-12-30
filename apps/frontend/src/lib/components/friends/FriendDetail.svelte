<script lang="ts">
import { onMount } from 'svelte';
import Heart from 'svelte-heros-v2/Heart.svelte';
import Plus from 'svelte-heros-v2/Plus.svelte';
import Users from 'svelte-heros-v2/Users.svelte';
import { goto } from '$app/navigation';
import { openWithKeyboard } from '$lib/actions/open-with-keyboard.js';
import { getAppContext } from '$lib/app-context.js';
import FabCreateMenu, {
  type FabCreateChoice,
  navigateForCreateChoice,
} from '$lib/components/FabCreateMenu.svelte';
import { formatDeceasedDate } from '$lib/components/friends/deceased-date.js';
import Button from '$lib/components/ui/Button.svelte';
import ConfirmDialog from '$lib/components/ui/ConfirmDialog.svelte';
import { CHIP_CLASSES } from '$lib/components/ui/chip-classes.js';
import Fab from '$lib/components/ui/Fab.svelte';
import { HEADING_CLASSES } from '$lib/components/ui/heading-classes.js';
import { SURFACE_CLASSES } from '$lib/components/ui/surface-classes.js';
import MarkdownView from '$lib/editor/MarkdownView.svelte';
import { createI18n } from '$lib/i18n/create-i18n.js';
import { formatLocalDate } from '$lib/i18n/format-date.js';
import type { FriendDetailLink } from '$lib/stores/keyboard-modes.js';

const i18n = createI18n();

import LastEncounterBadge from '$lib/components/encounters/LastEncounterBadge.svelte';
import FriendAvatar from '$lib/components/friends/FriendAvatar.svelte';
import RelationshipsSection from '$lib/components/friends/RelationshipsSection.svelte';
import AddDetailDropdown from '$lib/components/subresources/AddDetailDropdown.svelte';
import AddDetailSheet from '$lib/components/subresources/AddDetailSheet.svelte';
import SubresourceSection from '$lib/components/subresources/SubresourceSection.svelte';
import type { ContactCollectiveSummaryResponse, FriendResponse } from '$shared';
import { createCollectiveDescriptor } from './create-collective-descriptor.js';
import { createFriendAddDetailOptions } from './create-friend-add-detail-options.js';
import { hasProfileUrl } from './has-profile-url.js';
import { hasSafeUrl } from './has-safe-url.js';
import { createFriendDescriptors } from './subresource-descriptors.js';

const { api, logger, stores } = getAppContext();
const friends = stores.friends;
const visibleFriendDetailLinks = stores.keyboardModes.friendLinks.visibleItems;

interface Props {
  friend: FriendResponse;
}

let { friend }: Props = $props();

// Collectives state (loaded separately from friend data)
let collectives = $state<ContactCollectiveSummaryResponse[]>([]);

function loadCollectivesOnFriendChange() {
  if (friend.id !== '') {
    void loadCollectives();
  }
}

$effect(loadCollectivesOnFriendChange);

function reloadCollectives() {
  void loadCollectives();
}

// The collective descriptor removes a membership through the collectives API,
// so it has to tell this page to refetch afterwards.
const collectiveDescriptor = createCollectiveDescriptor({
  collectiveMembersApi: api.collectiveMembers,
  onChanged: reloadCollectives,
});
const descriptors = createFriendDescriptors({
  friendsStore: friends,
  friendNotesApi: api.friendNotes,
});
const friendAddDetailOptions = createFriendAddDetailOptions(descriptors, collectiveDescriptor);
const {
  address: addressDescriptor,
  circle: circleDescriptor,
  date: dateDescriptor,
  email: emailDescriptor,
  note: noteDescriptor,
  phone: phoneDescriptor,
  professionalHistory: professionalHistoryDescriptor,
  socialProfile: socialProfileDescriptor,
  url: urlDescriptor,
} = descriptors;

async function loadCollectives() {
  try {
    collectives = await api.friends.listFriendCollectives(friend.id);
  } catch (err) {
    logger.error({ err }, 'Failed to load collectives');
  }
}

// Keyboard link indices for "o" shortcut
let emailStartIndex = $derived(friend.phones.length);
let urlStartIndex = $derived(friend.phones.length + friend.emails.length);
// Only http(s) URLs are openable; the rest render as text and take no index.
let filteredUrlCount = $derived(friend.urls.filter(hasSafeUrl).length);
let socialStartIndex = $derived(friend.phones.length + friend.emails.length + filteredUrlCount);
let filteredSocialCount = $derived(
  (friend.socialProfiles ?? []).filter((profile) => hasProfileUrl(profile)).length,
);
let collectiveStartIndex = $derived(
  friend.phones.length + friend.emails.length + filteredUrlCount + filteredSocialCount,
);
let relationshipStartIndex = $derived(
  friend.phones.length +
    friend.emails.length +
    filteredUrlCount +
    filteredSocialCount +
    collectives.length,
);

function buildFriendDetailLinks() {
  const links: FriendDetailLink[] = [];

  for (const phone of friend.phones) {
    links.push({ url: `tel:${phone.phoneNumber}`, type: 'protocol' });
  }
  for (const email of friend.emails) {
    links.push({ url: `mailto:${email.emailAddress}`, type: 'protocol' });
  }
  for (const url of friend.urls) {
    if (hasSafeUrl(url) === true) {
      links.push({ url: url.url, type: 'external' });
    }
  }
  for (const profile of friend.socialProfiles ?? []) {
    if (hasProfileUrl(profile) === true) {
      links.push({ url: profile.profileUrl, type: 'external' });
    }
  }
  for (const collective of collectives) {
    links.push({ url: `/collectives/${collective.id}`, type: 'internal' });
  }
  if (friend.relationships !== undefined) {
    // Match RelationshipsSection grouping order: family → professional → social
    for (const category of ['family', 'professional', 'social'] as const) {
      for (const rel of friend.relationships.filter((r) => r.relationshipCategory === category)) {
        links.push({ url: `/friends/${rel.relatedFriendId}`, type: 'internal' });
      }
    }
  }

  return links;
}

let friendDetailLinks = $derived.by(buildFriendDetailLinks);

function syncFriendDetailLinks() {
  visibleFriendDetailLinks.set(friendDetailLinks);
  return function clearFriendDetailLinks() {
    visibleFriendDetailLinks.set([]);
  };
}

$effect(syncFriendDetailLinks);

// Friend deletion state (ConfirmDialog owns the in-flight and error state)
let shouldShowDeleteConfirm = $state(false);

// Mobile add modal state
let shouldShowMobileAddModal = $state(false);
let shouldShowFabCreateMenu = $state(false);

// Friend delete handler. Rejections propagate to ConfirmDialog, which keeps
// itself open and shows the reason.
async function handleDelete() {
  await friends.deleteFriend(friend.id);
  void goto('/friends');
}

// Dispatch the add event the chosen menu entry carries; each section (and the
// relationships section) listens for its own.
function dispatchAddEvent(shortcutEvent: string) {
  window.dispatchEvent(new CustomEvent(shortcutEvent));
}

function registerShortcutListeners() {
  function handleLogEncounter() {
    void goto(
      `/encounters/new?friendId=${friend.id}&friendName=${encodeURIComponent(friend.displayName)}`,
    );
  }

  function handleOpenFriendLink(e: Event) {
    const { index } = (e as CustomEvent).detail;
    const link = friendDetailLinks[index];
    if (link === undefined) {
      return;
    }

    switch (link.type) {
      case 'internal':
        void goto(link.url);
        break;
      case 'external':
        window.open(link.url, '_blank', 'noopener,noreferrer');
        break;
      case 'protocol':
        window.location.href = link.url;
        break;
    }
  }

  window.addEventListener('shortcut:log-encounter', handleLogEncounter);
  window.addEventListener('shortcut:open-friend-link', handleOpenFriendLink);

  return function removeShortcutListeners() {
    window.removeEventListener('shortcut:log-encounter', handleLogEncounter);
    window.removeEventListener('shortcut:open-friend-link', handleOpenFriendLink);
  };
}

onMount(registerShortcutListeners);

function isNamePart(part: string | null | undefined) {
  return typeof part === 'string' && part !== '';
}
</script>

<div class="space-y-6">
  <!-- Header with avatar and actions -->
  <div class="flex flex-col sm:flex-row items-center gap-6">
    <FriendAvatar
      displayName={friend.displayName}
      photoUrl={friend.photoUrl}
      size="lg"
    />

    <div class="flex-1 text-center sm:text-left">
      <div class="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
        <h1 class={HEADING_CLASSES.entity}>{friend.displayName}</h1>
        {#if friend.isDeceased}
          <span class="{CHIP_CLASSES.base} {CHIP_CLASSES.neutral}">{$i18n.t('friendDetail.deceased')}</span>
        {/if}
      </div>

      {#if friend.namePrefix || friend.nameFirst || friend.nameMiddle || friend.nameLast || friend.nameSuffix}
        <p class="text-gray-600 font-body mt-1">
          {[friend.namePrefix, friend.nameFirst, friend.nameMiddle, friend.nameLast, friend.nameSuffix]
            .filter(isNamePart)
            .join(' ')}
        </p>
      {/if}
      {#if friend.nickname}
        <p class="text-gray-700 font-body text-sm mt-1">"{friend.nickname}"</p>
      {/if}
      {#if friend.isDeceased && friend.deceasedDate !== undefined && friend.deceasedDatePrecision !== undefined}
        <p class="text-gray-600 font-body text-sm mt-1">
          {$i18n.t(`friendDetail.deceasedOn.${friend.deceasedDatePrecision}`, {
            date: formatDeceasedDate(friend.deceasedDate, friend.deceasedDatePrecision),
          })}
        </p>
      {/if}

      <!-- Last Encounter Badge -->
      <div class="mt-3">
        <LastEncounterBadge friendId={friend.id} friendName={friend.displayName} />
      </div>
    </div>

    <div class="flex gap-2">
      <!-- Desktop: Add dropdown (hidden on mobile) -->
      <div class="hidden sm:block">
        <AddDetailDropdown options={friendAddDetailOptions} onAdd={dispatchAddEvent} />
      </div>

      <Button
        variant="secondary"
        href="/friends/{friend.id}/edit"
        data-shortcut="e"
        data-shortcut-label="shortcuts.help.editFriend"
      >
        {$i18n.t('common.edit')}
      </Button>
      <Button variant="dangerOutline" onclick={() => shouldShowDeleteConfirm = true}>
        {$i18n.t('common.delete')}
      </Button>
    </div>
  </div>

  <!-- ==================== PROFESSIONAL HISTORY SECTION ==================== -->
  <!-- Always mounted so the add-work-experience shortcut/listener is registered
       even when the friend has no employment entries yet -->
  <SubresourceSection
    descriptor={professionalHistoryDescriptor}
    ownerId={friend.id}
    ownerName={friend.displayName}
    items={friend.professionalHistory ?? []}
  />

  <!-- ==================== ABOUT SECTION ==================== -->
  {#if friend.interests || friend.metInfo}
    <div class="space-y-4">
      <!-- Interests -->
      {#if friend.interests}
        <section class="space-y-2">
          <h2 class="{HEADING_CLASSES.section} {SURFACE_CLASSES.sectionHeading}">
            <Heart class="w-5 h-5" strokeWidth="2" />
            {$i18n.t('friendDetail.sections.interestsHobbies')}
          </h2>
          <div class="p-3 bg-gray-50 rounded-lg">
            <MarkdownView source={friend.interests} />
          </div>
        </section>
      {/if}

      <!-- How We Met -->
      {#if friend.metInfo}
        <section class="space-y-2">
          <h2 class="{HEADING_CLASSES.section} {SURFACE_CLASSES.sectionHeading}">
            <Users class="w-5 h-5" strokeWidth="2" />
            {$i18n.t('friendDetail.sections.howWeMet')}
          </h2>
          <div class="p-3 bg-gray-50 rounded-lg font-body space-y-1">
            {#if friend.metInfo.metDate || friend.metInfo.metLocation}
              <div class="text-gray-600">
                {#if friend.metInfo.metDate}
                  <span>{formatLocalDate(friend.metInfo.metDate)}</span>
                {/if}
                {#if friend.metInfo.metDate && friend.metInfo.metLocation} {$i18n.t('friendDetail.metAt')} {/if}
                {#if friend.metInfo.metLocation}
                  <span>{friend.metInfo.metLocation}</span>
                {/if}
              </div>
            {/if}
            {#if friend.metInfo.metContext}
              <MarkdownView source={friend.metInfo.metContext} />
            {/if}
          </div>
        </section>
      {/if}
    </div>
  {/if}

  <!-- ==================== NOTES SECTION ==================== -->
  <SubresourceSection descriptor={noteDescriptor} ownerId={friend.id} ownerName={friend.displayName} />

  <!-- ==================== CONTACT DETAILS SECTION ==================== -->
  <SubresourceSection
    descriptor={phoneDescriptor}
    ownerId={friend.id}
    ownerName={friend.displayName}
    items={friend.phones}
    linkStartIndex={0}
  />

  <SubresourceSection
    descriptor={emailDescriptor}
    ownerId={friend.id}
    ownerName={friend.displayName}
    items={friend.emails}
    linkStartIndex={emailStartIndex}
  />

  <SubresourceSection
    descriptor={addressDescriptor}
    ownerId={friend.id}
    ownerName={friend.displayName}
    items={friend.addresses}
  />

  <SubresourceSection
    descriptor={urlDescriptor}
    ownerId={friend.id}
    ownerName={friend.displayName}
    items={friend.urls}
    linkStartIndex={urlStartIndex}
  />

  <SubresourceSection
    descriptor={socialProfileDescriptor}
    ownerId={friend.id}
    ownerName={friend.displayName}
    items={friend.socialProfiles ?? []}
    linkStartIndex={socialStartIndex}
  />

  <!-- ==================== IMPORTANT DATES SECTION ==================== -->
  <SubresourceSection
    descriptor={dateDescriptor}
    ownerId={friend.id}
    ownerName={friend.displayName}
    items={friend.dates ?? []}
  />

  <!-- ==================== CIRCLES SECTION ==================== -->
  <SubresourceSection
    descriptor={circleDescriptor}
    ownerId={friend.id}
    ownerName={friend.displayName}
    items={friend.circles ?? []}
  />

  <!-- ==================== COLLECTIVES SECTION ==================== -->
  <SubresourceSection
    descriptor={collectiveDescriptor}
    ownerId={friend.id}
    ownerName={friend.displayName}
    items={collectives}
    linkStartIndex={collectiveStartIndex}
  />

  <!-- ==================== RELATIONSHIPS SECTION ==================== -->
  <RelationshipsSection
    friendId={friend.id}
    relationships={friend.relationships ?? []}
    linkStartIndex={relationshipStartIndex}
    existingRelationshipFriendIds={friend.relationships?.map(r => r.relatedFriendId)}
  />

  <!-- ==================== METADATA FOOTER ==================== -->
  <section class="text-sm text-gray-600 font-body">
    <div class="flex flex-wrap gap-4">
      <span>{$i18n.t('friendDetail.metadata.created')} {formatLocalDate(friend.createdAt)}</span>
      <span>{$i18n.t('friendDetail.metadata.updated')} {formatLocalDate(friend.updatedAt)}</span>
    </div>
  </section>
</div>

<!-- Mobile FAB: tap = merged create menu (with a contextual "add detail" entry) -->
<Fab onclick={() => (shouldShowFabCreateMenu = true)} label={$i18n.t('common.createNew')}>
  <Plus class="w-6 h-6" strokeWidth="2" />
</Fab>

<!-- Mobile create menu with a contextual "add detail" entry for this friend. -->
{#if shouldShowFabCreateMenu}
  <FabCreateMenu
    onSelect={(choice: FabCreateChoice) => {
      shouldShowFabCreateMenu = false;
      navigateForCreateChoice(choice);
    }}
    onAddDetail={() => {
      shouldShowFabCreateMenu = false;
      shouldShowMobileAddModal = true;
    }}
    onClose={() => (shouldShowFabCreateMenu = false)}
  />
{/if}

<!-- Mobile add detail modal -->
{#if shouldShowMobileAddModal}
  <AddDetailSheet
    options={friendAddDetailOptions}
    onSelect={(shortcutEvent) => {
      // Close this picker and mount the edit form in one synchronous flush,
      // inside the tap, so the form's auto-focused field claims the keyboard.
      openWithKeyboard(() => {
        shouldShowMobileAddModal = false;
        dispatchAddEvent(shortcutEvent);
      });
    }}
    onClose={() => shouldShowMobileAddModal = false}
  />
{/if}

<!-- Delete friend confirmation -->
{#if shouldShowDeleteConfirm}
  <ConfirmDialog
    title={$i18n.t('friendDetail.delete.title')}
    description={$i18n.t('friendDetail.delete.confirmMessage')}
    itemPreview={friend.displayName}
    onConfirm={handleDelete}
    onClose={() => (shouldShowDeleteConfirm = false)}
  />
{/if}
