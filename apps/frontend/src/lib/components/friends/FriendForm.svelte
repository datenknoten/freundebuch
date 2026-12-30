<script lang="ts">
import { untrack } from 'svelte';
import Camera from 'svelte-heros-v2/Camera.svelte';
import { goto } from '$app/navigation';
import type { FriendCreateData } from '$lib/api/friend-create-data.js';
import { getAppContext } from '$lib/app-context.js';
import AlertBanner from '$lib/components/AlertBanner.svelte';
import { type DeceasedPrecisionChoice } from '$lib/components/friends/deceased-date.js';
import FriendAvatar from '$lib/components/friends/FriendAvatar.svelte';
import ImageCropModal from '$lib/components/friends/ImageCropModal.svelte';
import { isDeceasedDateInFuture } from '$lib/components/friends/is-deceased-date-in-future.js';
import { toDeceasedFormFields } from '$lib/components/friends/to-deceased-form-fields.js';
import { toDeceasedInput } from '$lib/components/friends/to-deceased-input.js';
import Button from '$lib/components/ui/Button.svelte';
import ConfirmDialog from '$lib/components/ui/ConfirmDialog.svelte';
import FormCheckbox from '$lib/components/ui/FormCheckbox.svelte';
import FormInput from '$lib/components/ui/FormInput.svelte';
import FormSelect from '$lib/components/ui/FormSelect.svelte';
import { FOCUS_RING } from '$lib/components/ui/focus-ring.js';
import { HEADING_CLASSES } from '$lib/components/ui/heading-classes.js';
import Spinner from '$lib/components/ui/Spinner.svelte';
import MarkdownEditor from '$lib/editor/MarkdownEditor.svelte';
import MarkdownField from '$lib/editor/MarkdownField.svelte';
import { InvalidFriendFormError } from '$lib/errors/invalid-friend-form.error.js';
import { createI18n } from '$lib/i18n/create-i18n.js';
import { localToday } from '$lib/utils/local-today.js';
import { ALLOWED_MIME_TYPES, type FriendResponse, MAX_FILE_SIZE } from '$shared';

const i18n = createI18n();
const { api, logger, stores } = getAppContext();
const friends = stores.friends;

// The interests editor is labelled by its visible section heading.
const interestsLabelId = $props.id();

interface Props {
  friend?: FriendResponse;
  /** Onboarding mode - for creating the user's self-friend */
  isOnboarding?: boolean;
  /** Custom submit handler (used in onboarding mode) */
  onSubmit?: (data: FriendCreateData) => Promise<void>;
  /** Custom submit button label */
  submitLabel?: string;
  /** External loading state (used in onboarding mode) */
  isLoading?: boolean;
  /** When set, the new friend is added to this collective after creation */
  addToCollective?: { id: string; roleId?: string };
}

let {
  friend,
  isOnboarding = false,
  onSubmit: onSubmitProp,
  submitLabel,
  isLoading: externalIsLoading,
  addToCollective,
}: Props = $props();

const isEditing = $derived(friend !== undefined && isOnboarding === false);

// Photo state - initialize with functions to capture initial values
let photoUrl = $state((() => friend?.photoUrl)());
let photoPreview = $state<string | null>(null);
let photoFile = $state<File | null>(null);
let photoError = $state('');
let isUploadingPhoto = $state(false);
let fileInput: HTMLInputElement;

// Crop modal state
let shouldShowCropModal = $state(false);
let cropImageUrl = $state<string | null>(null);

// Form state - initialize with functions to capture initial values
let displayName = $state((() => friend?.displayName ?? '')());
// The avatar derives initials from this string, so it must stay a string even
// during SSR, where i18next has not been initialised and `t()` yields nothing.
const avatarName = $derived(
  displayName.length > 0 ? displayName : ($i18n.t('friends.newFriend') ?? ''),
);
let nickname = $state((() => friend?.nickname ?? '')());
let namePrefix = $state((() => friend?.namePrefix ?? '')());
let nameFirst = $state((() => friend?.nameFirst ?? '')());
let nameMiddle = $state((() => friend?.nameMiddle ?? '')());
let nameLast = $state((() => friend?.nameLast ?? '')());
let nameSuffix = $state((() => friend?.nameSuffix ?? '')());
let maidenName = $state((() => friend?.maidenName ?? '')());

// The display name mirrors the name parts until the user types their own.
// `lastAutoDisplayName` records what the sync last wrote, so a display name
// that no longer matches it is a manual edit and the sync steps back.
const generatedDisplayName = $derived(
  [namePrefix, nameFirst, nameMiddle, nameLast, nameSuffix]
    .filter((part) => part.length > 0)
    .join(' ')
    .trim(),
);

let lastAutoDisplayName = (() => friend?.displayName ?? '')();
let isDisplayNameSyncPrimed = false;

function syncDisplayName() {
  const generated = generatedDisplayName;
  function applyGeneratedDisplayName() {
    // The first run only primes the baseline: an existing friend keeps the
    // display name it was saved with, however its name parts read.
    if (isDisplayNameSyncPrimed === false) {
      isDisplayNameSyncPrimed = true;
      return;
    }
    if (generated.length === 0) {
      return;
    }
    if (displayName !== lastAutoDisplayName && displayName.trim().length > 0) {
      return;
    }
    displayName = generated;
    lastAutoDisplayName = generated;
  }
  untrack(applyGeneratedDisplayName);
}

$effect(syncDisplayName);

// Epic 1B: Interests field - initialize with function to capture initial value
// Note: Professional information (job, org, dept) is now managed in the Professional History subresource
let interests = $state((() => friend?.interests ?? '')());

// Epic 1B: How/where met - initialize with functions to capture initial values
let metDate = $state((() => friend?.metInfo?.metDate ?? '')());
let metLocation = $state((() => friend?.metInfo?.metLocation ?? '')());
let metContext = $state((() => friend?.metInfo?.metContext ?? '')());

// Deceased state, edit mode only - initialize with a function to capture initial values
const initialDeceased = (() => toDeceasedFormFields(friend))();
let isDeceased = $state((() => friend?.isDeceased ?? false)());
let deceasedPrecision = $state<DeceasedPrecisionChoice>(initialDeceased.precision);
let deceasedDay = $state(initialDeceased.day);
let deceasedMonth = $state(initialDeceased.month);
let deceasedYear = $state(initialDeceased.year);

const precisionChoices: DeceasedPrecisionChoice[] = ['unknown', 'day', 'month', 'year'];
const precisionOptions = $derived(
  precisionChoices.map((value) => ({
    value,
    label: $i18n.t(`friendForm.deceasedPrecision.${value}`),
  })),
);

const monthKeys = [
  'months.january',
  'months.february',
  'months.march',
  'months.april',
  'months.may',
  'months.june',
  'months.july',
  'months.august',
  'months.september',
  'months.october',
  'months.november',
  'months.december',
];
const months = $derived(
  monthKeys.map((key, index) => ({ value: String(index + 1), label: $i18n.t(key) })),
);

let isInternalLoading = $state(false);
const isLoading = $derived(externalIsLoading ?? isInternalLoading);
let error = $state('');

function emptyToUndefined(value: string) {
  return value === '' ? undefined : value;
}

function emptyToNull(value: string) {
  return value === '' ? null : value;
}

function triggerPhotoUpload() {
  fileInput?.click();
}

async function handlePhotoSelect(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  photoError = '';

  if (file === undefined) {
    return;
  }

  if (ALLOWED_MIME_TYPES.includes(file.type as (typeof ALLOWED_MIME_TYPES)[number]) === false) {
    photoError = $i18n.t('friendForm.photo.invalidType', {
      types: ALLOWED_MIME_TYPES.map((t) => t.replace('image/', '')).join(', '),
    });
    return;
  }

  // Validate file size
  if (file.size > MAX_FILE_SIZE) {
    photoError = $i18n.t('friendForm.photo.tooLarge', { size: MAX_FILE_SIZE / 1024 / 1024 });
    return;
  }

  const reader = new FileReader();
  function openCropModal() {
    cropImageUrl = reader.result as string;
    shouldShowCropModal = true;
  }
  reader.onload = openCropModal;
  reader.readAsDataURL(file);

  // Reset file input so the same file can be selected again
  input.value = '';
}

async function handleCropComplete(croppedBlob: Blob) {
  shouldShowCropModal = false;
  cropImageUrl = null;

  // Create a File from the Blob
  const croppedFile = new File([croppedBlob], 'avatar.jpg', { type: 'image/jpeg' });
  photoFile = croppedFile;

  // Create preview from cropped blob
  photoPreview = URL.createObjectURL(croppedBlob);

  // If editing, upload immediately
  if (isEditing === true && friend !== undefined) {
    await uploadPhoto();
  }
}

function handleCropCancel() {
  shouldShowCropModal = false;
  cropImageUrl = null;
}

async function uploadPhoto() {
  if (photoFile === null || friend === undefined) {
    return;
  }

  isUploadingPhoto = true;
  photoError = '';

  try {
    const result = await friends.uploadPhoto(friend.id, photoFile);
    photoUrl = result.photoUrl;
    photoPreview = null;
    photoFile = null;
  } catch (err) {
    photoError =
      err instanceof Error && err.message !== ''
        ? err.message
        : $i18n.t('friendForm.photo.uploadError');
  } finally {
    isUploadingPhoto = false;
  }
}

let isConfirmingPhotoRemoval = $state(false);

async function handleDeletePhoto() {
  if (friend === undefined) {
    return;
  }

  isUploadingPhoto = true;

  try {
    await friends.deletePhoto(friend.id);
    photoUrl = undefined;
    photoPreview = null;
    photoFile = null;
  } finally {
    isUploadingPhoto = false;
  }
}

async function handleSubmit(e: Event) {
  e.preventDefault();
  error = '';
  isInternalLoading = true;

  try {
    // Met info is only sent when one of its fields is filled
    const metInfo =
      metDate !== '' || metLocation !== '' || metContext !== ''
        ? {
            metDate: emptyToUndefined(metDate),
            metLocation: emptyToUndefined(metLocation),
            metContext: emptyToUndefined(metContext),
          }
        : undefined;

    // Professional history and the other sub-resources are added on the detail page
    const friendData: FriendCreateData = {
      displayName,
      nickname: emptyToUndefined(nickname),
      namePrefix: emptyToUndefined(namePrefix),
      nameFirst: emptyToUndefined(nameFirst),
      nameMiddle: emptyToUndefined(nameMiddle),
      nameLast: emptyToUndefined(nameLast),
      nameSuffix: emptyToUndefined(nameSuffix),
      maidenName: emptyToUndefined(maidenName),
      interests: emptyToUndefined(interests),
      metInfo,
    };

    // Onboarding mode - call the custom submit handler
    if (isOnboarding === true && onSubmitProp !== undefined) {
      await onSubmitProp(friendData);
      return; // Parent handles navigation
    }

    if (isEditing === true && friend !== undefined) {
      await updateAndNavigate(friend.id, metInfo);
      return;
    }
    await createAndNavigate(friendData);
  } catch (err) {
    error =
      err instanceof Error && err.message !== '' ? err.message : $i18n.t('friendForm.saveError');
    isInternalLoading = false;
  }
}

// Core fields only: sub-resources (phones, emails, professional history, …) are
// edited inline on the detail page.
async function updateAndNavigate(friendId: string, metInfo: FriendCreateData['metInfo']) {
  const deceased =
    isDeceased === true
      ? toDeceasedInput({
          precision: deceasedPrecision,
          day: deceasedDay,
          month: deceasedMonth,
          year: deceasedYear,
        })
      : null;
  if (deceased === undefined) {
    throw new InvalidFriendFormError($i18n.t('friendForm.deceasedDateInvalid'));
  }
  if (deceased !== null && isDeceasedDateInFuture(deceased, localToday()) === true) {
    throw new InvalidFriendFormError($i18n.t('friendForm.deceasedDateInFuture'));
  }

  await friends.updateFriend(friendId, {
    displayName,
    nickname: emptyToNull(nickname),
    namePrefix: emptyToNull(namePrefix),
    nameFirst: emptyToNull(nameFirst),
    nameMiddle: emptyToNull(nameMiddle),
    nameLast: emptyToNull(nameLast),
    nameSuffix: emptyToNull(nameSuffix),
    maidenName: emptyToNull(maidenName),
    interests: emptyToNull(interests),
    deceased,
  });
  if (metInfo !== undefined) {
    await friends.setMetInfo(friendId, metInfo);
  }
  await goto(`/friends/${friendId}`);
}

// Core fields only: sub-resources are added inline on the detail page after creation.
async function createAndNavigate(friendData: FriendCreateData) {
  const newFriend = await friends.createFriend(friendData);
  if (
    addToCollective !== undefined &&
    (await joinCollective(addToCollective, newFriend.id)) === true
  ) {
    // Only return to the collective once the friend is actually a member
    await goto(`/collectives/${addToCollective.id}`);
    return;
  }
  await goto(`/friends/${newFriend.id}`);
}

// Resolves `false` when the friend could not join (no role resolvable, or the
// request failed): the friend exists either way, so the caller lands on it and
// nothing is lost.
async function joinCollective(collective: { id: string; roleId?: string }, friendId: string) {
  try {
    const roleId =
      collective.roleId !== undefined && collective.roleId !== ''
        ? collective.roleId
        : await findDefaultRoleId(collective.id);
    if (roleId === undefined || roleId === '') {
      return false;
    }
    await api.collectiveMembers.addMember(collective.id, { friendId, roleId });
    return true;
  } catch (err) {
    logger.error({ err }, 'Failed to add new friend to collective');
    return false;
  }
}

// The collective type's default role is its first one by sort order.
async function findDefaultRoleId(collectiveId: string) {
  const collective = await api.collectives.getCollective(collectiveId);
  return collective.type.roles.toSorted((a, b) => a.sortOrder - b.sortOrder)[0]?.id;
}
</script>

<form onsubmit={handleSubmit} class="space-y-6">
  {#if error.length > 0}
    <AlertBanner variant="error">{error}</AlertBanner>
  {/if}

  <!-- Avatar with photo upload -->
  <div class="flex flex-col items-center gap-3">
    <input
      type="file"
      accept={ALLOWED_MIME_TYPES.join(',')}
      class="hidden"
      bind:this={fileInput}
      onchange={handlePhotoSelect}
      disabled={isLoading || isUploadingPhoto}
    />

    <button
      type="button"
      onclick={triggerPhotoUpload}
      disabled={isLoading || isUploadingPhoto || !isEditing}
      class="relative group rounded-full {FOCUS_RING} disabled:cursor-not-allowed"
      title={isEditing
        ? $i18n.t('friendForm.photo.uploadTitle')
        : $i18n.t('friendForm.photo.saveFirstTitle')}
    >
      {#if photoPreview}
        <img
          src={photoPreview}
          alt={$i18n.t('friendForm.photo.previewAlt')}
          class="w-24 h-24 rounded-full object-cover"
        />
      {:else}
        <FriendAvatar displayName={avatarName} photoUrl={photoUrl} size="lg" />
      {/if}

      {#if isUploadingPhoto}
        <div class="absolute inset-0 bg-gray-900/50 rounded-full flex items-center justify-center">
          <Spinner tone="white" />
        </div>
      {:else if isEditing}
        <div class="absolute inset-0 bg-black/0 group-hover:bg-black/40 rounded-full flex items-center justify-center transition-colors">
          <Camera class="w-6 h-6 text-white opacity-0 group-hover:opacity-100 transition-opacity" strokeWidth="2" />
        </div>
      {/if}
    </button>

    {#if isEditing && photoUrl}
      <button
        type="button"
        onclick={() => (isConfirmingPhotoRemoval = true)}
        disabled={isLoading || isUploadingPhoto}
        class="text-sm text-red-600 hover:text-red-700 font-body disabled:opacity-50 {FOCUS_RING}"
      >
        {$i18n.t('friendForm.photo.remove')}
      </button>
    {:else if !isEditing}
      <p class="text-xs text-gray-500 font-body">{$i18n.t('friendForm.photo.saveFirstHint')}</p>
    {:else}
      <p class="text-xs text-gray-500 font-body">{$i18n.t('friendForm.photo.uploadHint')}</p>
    {/if}

    {#if photoError.length > 0}
      <p class="text-sm text-red-600 font-body">{photoError}</p>
    {/if}
  </div>

  <!-- Name parts -->
  <div class="space-y-4">
    <h3 class={HEADING_CLASSES.sub}>{$i18n.t('friendForm.nameHeading')}</h3>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <FormInput
        id="namePrefix"
        label={$i18n.t('friendForm.prefix')}
        bind:value={namePrefix}
        placeholder={$i18n.t('friendForm.prefixPlaceholder')}
        disabled={isLoading}
      />
      <FormInput
        id="nameFirst"
        label={$i18n.t('friendForm.firstName')}
        bind:value={nameFirst}
        disabled={isLoading}
        autofocus
      />
      <FormInput
        id="nameMiddle"
        label={$i18n.t('friendForm.middleName')}
        bind:value={nameMiddle}
        disabled={isLoading}
      />
      <FormInput
        id="nameLast"
        label={$i18n.t('friendForm.lastName')}
        bind:value={nameLast}
        disabled={isLoading}
      />
      <FormInput
        id="nameSuffix"
        label={$i18n.t('friendForm.suffix')}
        bind:value={nameSuffix}
        placeholder={$i18n.t('friendForm.suffixPlaceholder')}
        disabled={isLoading}
      />
      <FormInput
        id="maidenName"
        label={$i18n.t('friendForm.maidenName')}
        bind:value={maidenName}
        disabled={isLoading}
      />
    </div>

    <FormInput
      id="displayName"
      label={$i18n.t('friendForm.displayName')}
      bind:value={displayName}
      required
      helper={$i18n.t('friendForm.displayNameHelper')}
      disabled={isLoading}
    />
    <FormInput
      id="nickname"
      label={$i18n.t('friendForm.nickname')}
      bind:value={nickname}
      disabled={isLoading}
    />
  </div>

  <!-- Epic 1B: Interests -->
  <div class="space-y-2">
    <h3 id={interestsLabelId} class={HEADING_CLASSES.sub}>
      {$i18n.t('friendDetail.sections.interestsHobbies')}
    </h3>
    <MarkdownEditor
      bind:value={interests}
      labelledBy={interestsLabelId}
      placeholder={$i18n.t('friendForm.interestsPlaceholder')}
      disabled={isLoading}
    />
  </div>

  <!-- Epic 1B: How/Where Met -->
  <div class="space-y-4">
    <h3 class={HEADING_CLASSES.sub}>{$i18n.t('friendDetail.sections.howWeMet')}</h3>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <FormInput
        id="metDate"
        type="date"
        label={$i18n.t('friendForm.metDate')}
        bind:value={metDate}
        disabled={isLoading}
      />
      <FormInput
        id="metLocation"
        label={$i18n.t('friendForm.metLocation')}
        bind:value={metLocation}
        placeholder={$i18n.t('friendForm.metLocationPlaceholder')}
        disabled={isLoading}
      />
    </div>
    <MarkdownField
      bind:value={metContext}
      label={$i18n.t('friendForm.metContext')}
      placeholder={$i18n.t('friendForm.metContextPlaceholder')}
      disabled={isLoading}
    />
  </div>

  {#if isEditing}
    <div class="space-y-4">
      <h3 class={HEADING_CLASSES.sub}>{$i18n.t('friendForm.deceasedHeading')}</h3>
      <FormCheckbox
        id="isDeceased"
        label={$i18n.t('friendForm.isDeceased')}
        bind:checked={isDeceased}
        disabled={isLoading}
      />
      {#if isDeceased}
        <FormSelect
          id="deceasedPrecision"
          label={$i18n.t('friendForm.deceasedDate')}
          bind:value={deceasedPrecision}
          options={precisionOptions}
          disabled={isLoading}
        />
        {#if deceasedPrecision === 'day'}
          <FormInput
            id="deceasedDay"
            type="date"
            label={$i18n.t('friendForm.deceasedDay')}
            bind:value={deceasedDay}
            max={localToday()}
            disabled={isLoading}
          />
        {:else if deceasedPrecision === 'month'}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormSelect
              id="deceasedMonth"
              label={$i18n.t('friendForm.deceasedMonth')}
              bind:value={deceasedMonth}
              options={months}
              placeholderOption={$i18n.t('friendForm.deceasedMonthPlaceholder')}
              disabled={isLoading}
            />
            <FormInput
              id="deceasedYear"
              type="number"
              label={$i18n.t('friendForm.deceasedYear')}
              bind:value={deceasedYear}
              disabled={isLoading}
            />
          </div>
        {:else if deceasedPrecision === 'year'}
          <FormInput
            id="deceasedYear"
            type="number"
            label={$i18n.t('friendForm.deceasedYear')}
            bind:value={deceasedYear}
            disabled={isLoading}
          />
        {/if}
      {/if}
    </div>
  {/if}

  <!-- Form actions -->
  <div
    class="sticky bottom-0 bg-white border-t border-gray-200 py-4 -mx-8 px-8 flex gap-3 justify-end"
  >
    {#if !isOnboarding}
      <Button
        variant="secondary"
        href={isEditing && friend
          ? `/friends/${friend.id}`
          : addToCollective
            ? `/collectives/${addToCollective.id}`
            : '/friends'}
      >
        {$i18n.t('common.cancel')}
      </Button>
    {/if}

    <Button type="submit" loading={isLoading} disabled={displayName.trim().length === 0}>
      {#if submitLabel !== undefined && submitLabel.length > 0}
        {submitLabel}
      {:else if isEditing}
        {$i18n.t('friendForm.saveChanges')}
      {:else}
        {$i18n.t('friendForm.create')}
      {/if}
    </Button>
  </div>
</form>

<!-- Image Crop Modal -->
{#if shouldShowCropModal && cropImageUrl}
  <ImageCropModal
    imageUrl={cropImageUrl}
    onCrop={handleCropComplete}
    onClose={handleCropCancel}
  />
{/if}

{#if isConfirmingPhotoRemoval}
  <ConfirmDialog
    title={$i18n.t('friendForm.photo.removeTitle')}
    description={$i18n.t('friendForm.photo.removeConfirm')}
    confirmLabel={$i18n.t('friendForm.photo.remove')}
    confirmVariant="caution"
    onConfirm={handleDeletePhoto}
    onClose={() => (isConfirmingPhotoRemoval = false)}
  />
{/if}
