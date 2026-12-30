<script lang="ts">
import { onMount } from 'svelte';
import type { FriendNoteData } from '$lib/api/friend-notes.js';
import { getAppContext } from '$lib/app-context.js';
import { encounterDisplayTitle } from '$lib/components/encounters/encounter-display';
import FriendSearchInput from '$lib/components/friends/FriendSearchInput.svelte';
import { createDirtyTracker } from '$lib/components/ui/dirty-tracker.svelte.js';
import FormSelect from '$lib/components/ui/FormSelect.svelte';
import { FORM_CLASSES } from '$lib/components/ui/form-classes.js';
import MarkdownField from '$lib/editor/MarkdownField.svelte';
import { createI18n } from '$lib/i18n/create-i18n.js';
import { formatLocalDate } from '$lib/i18n/format-date.js';
import type { FriendNoteResponse, FriendSearchResultResponse } from '$shared';
import { noteExcerpt } from './note-excerpt.js';

const i18n = createI18n();
const { api, logger } = getAppContext();

interface Props {
  initialData?: FriendNoteResponse;
  /** The friend the note is about (excluded from the source picker) */
  friendId: string;
  /** The friend's current notes, offered as supersede targets */
  notes: FriendNoteResponse[];
  disabled?: boolean;
  onchange?: () => void;
}

let { initialData, friendId, notes, disabled = false, onchange }: Props = $props();

interface Option {
  value: string;
  label: string;
}

// Form state - initialize with functions to capture initial values
let content = $state((() => initialData?.content ?? '')());
let encounterId = $state((() => initialData?.encounter?.id ?? '')());
let sourceFriend = $state<FriendSearchResultResponse | null>(
  (() => initialData?.sourceFriend ?? null)(),
);
let supersedesNoteId = $state((() => initialData?.supersedesNoteId ?? '')());
let encounterOptions = $state<Option[]>([]);

function trackDirtyFields() {
  content;
  encounterId;
  sourceFriend;
  supersedesNoteId;
}

createDirtyTracker(trackDirtyFields, () => onchange);

function formatDate(dateStr: string) {
  return formatLocalDate(dateStr, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

async function loadEncounterOptions() {
  const options: Option[] = [];
  try {
    const page = await api.encounters.listEncounters({ pageSize: 20 });
    for (const item of page.data) {
      options.push({
        value: item.id,
        label: `${encounterDisplayTitle($i18n.t, item)} · ${formatDate(item.encounterDate)}`,
      });
    }
  } catch (err) {
    logger.error({ err }, 'Failed to load encounters for the note form');
  }
  const current = initialData?.encounter ?? null;
  if (current !== null && options.some((option) => option.value === current.id) === false) {
    options.push({
      value: current.id,
      label: `${encounterDisplayTitle($i18n.t, { ...current, friends: [] })} · ${formatDate(current.encounterDate)}`,
    });
  }
  encounterOptions = options;
}

onMount(loadEncounterOptions);

const encounterSelectOptions = $derived<Option[]>([
  { value: '', label: $i18n.t('subresources.note.noEncounter') },
  ...encounterOptions,
]);

function noteLabel(note: FriendNoteResponse) {
  return `${noteExcerpt(note.content)} · ${formatDate(note.createdAt)}`;
}

const supersedeOptions = $derived<Option[]>([
  { value: '', label: $i18n.t('subresources.note.noSupersedes') },
  ...notes
    .filter(
      (n) =>
        n.id !== initialData?.id &&
        (n.supersededByNoteId === null || n.supersededByNoteId === initialData?.id) &&
        (initialData === undefined || n.createdAt < initialData.createdAt),
    )
    .map((n) => ({ value: n.id, label: noteLabel(n) })),
]);

export function getData() {
  return {
    content: content.trim(),
    encounterId: encounterId === '' ? null : encounterId,
    sourceFriendId: sourceFriend?.id ?? null,
    supersedesNoteId: supersedesNoteId === '' ? null : supersedesNoteId,
  } satisfies FriendNoteData;
}

export function isValid() {
  return content.trim().length > 0;
}
</script>

<div class="space-y-4">
  <MarkdownField
    bind:value={content}
    label={$i18n.t('subresources.note.content')}
    {disabled}
    placeholder={$i18n.t('subresources.note.placeholder.content')}
  />

  <div class="space-y-2">
    <span class={FORM_CLASSES.label}>{$i18n.t('subresources.note.sourceFriend')}</span>
    <FriendSearchInput
      placeholder={$i18n.t('subresources.note.sourceFriendPlaceholder')}
      excludeFriendId={friendId}
      {disabled}
      selected={sourceFriend}
      onSelect={(friend) => (sourceFriend = friend)}
      onClear={() => (sourceFriend = null)}
    />
  </div>

  <FormSelect
    id="note-encounter"
    label={$i18n.t('subresources.note.encounter')}
    bind:value={encounterId}
    options={encounterSelectOptions}
    {disabled}
  />

  <FormSelect
    id="note-supersedes"
    label={$i18n.t('subresources.note.supersedes')}
    bind:value={supersedesNoteId}
    options={supersedeOptions}
    {disabled}
  />
</div>
