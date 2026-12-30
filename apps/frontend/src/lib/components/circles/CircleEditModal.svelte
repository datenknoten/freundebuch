<script lang="ts">
import ExclamationTriangle from 'svelte-heros-v2/ExclamationTriangle.svelte';
import type { CircleData } from '$lib/api/circles.js';
import { getAppContext } from '$lib/app-context.js';
import AlertBanner from '$lib/components/AlertBanner.svelte';
import CircleChip from '$lib/components/circles/CircleChip.svelte';
import Button from '$lib/components/ui/Button.svelte';
import FormInput from '$lib/components/ui/FormInput.svelte';
import { FOCUS_RING } from '$lib/components/ui/focus-ring.js';
import { FORM_CLASSES } from '$lib/components/ui/form-classes.js';
import { HEADING_CLASSES } from '$lib/components/ui/heading-classes.js';
import Modal from '$lib/components/ui/Modal.svelte';
import { createI18n } from '$lib/i18n/create-i18n.js';
import { CIRCLE_COLORS, type CircleResponse } from '$shared';

const i18n = createI18n();
const circles = getAppContext().stores.circles;
const circlesList = circles.list;

interface Props {
  circle?: CircleResponse | null;
  onClose: () => void;
}

let { circle = null, onClose }: Props = $props();

const isEditing = $derived(circle !== null);

const uid = $props.id();
const formId = `circle-form-${uid}`;

let formName = $state('');
let formColor = $state<string>(CIRCLE_COLORS[5]);
let formParentId = $state<string | null>(null);
let formError = $state('');
let nameError = $state<string | undefined>(undefined);
let isSubmitting = $state(false);
let shouldShowUnsavedWarning = $state(false);

// Track which circle we initialized for (to detect when circle prop changes)
let initializedForCircleId = $state<string | null | undefined>(undefined);

function syncFormWithCircle() {
  const circleId = circle?.id ?? null;
  if (initializedForCircleId !== circleId) {
    formName = circle?.name ?? '';
    formColor = circle?.color ?? CIRCLE_COLORS[5];
    formParentId = circle?.parentCircleId ?? null;
    formError = '';
    nameError = undefined;
    initializedForCircleId = circleId;
  }
}

$effect(syncFormWithCircle);

// Exclude the current circle and its descendants to prevent circular parent references
function getParentOptionsTree() {
  const currentCircleId = circle?.id ?? null;

  function getDescendantIds(parentId: string): Set<string> {
    const ids = new Set<string>();
    for (const c of $circlesList) {
      if (c.parentCircleId === parentId) {
        ids.add(c.id);
        const childIds = getDescendantIds(c.id);
        for (const id of childIds) {
          ids.add(id);
        }
      }
    }
    return ids;
  }

  const excludeIds =
    currentCircleId !== null && currentCircleId !== ''
      ? getDescendantIds(currentCircleId)
      : new Set<string>();
  if (currentCircleId !== null && currentCircleId !== '') {
    excludeIds.add(currentCircleId);
  }

  function buildTree(
    parentId: string | null,
    depth: number,
  ): Array<{ circle: CircleResponse; depth: number }> {
    const result: Array<{ circle: CircleResponse; depth: number }> = [];
    const children = $circlesList.filter(
      (c) => c.parentCircleId === parentId && excludeIds.has(c.id) === false,
    );

    for (const child of children) {
      result.push({ circle: child, depth });
      result.push(...buildTree(child.id, depth + 1));
    }
    return result;
  }

  return buildTree(null, 0);
}

async function handleSubmit(e: SubmitEvent) {
  e.preventDefault();
  formError = '';
  nameError = undefined;

  if (formName.trim().length === 0) {
    nameError = $i18n.t('circles.form.nameRequired');
    return;
  }

  isSubmitting = true;

  try {
    const input: CircleData = {
      name: formName.trim(),
      color: formColor,
      parentCircleId: formParentId,
    };

    if (isEditing === true && circle !== null) {
      await circles.updateCircle(circle.id, input);
    } else {
      await circles.createCircle(input);
    }

    onClose();
  } catch (err) {
    formError =
      err instanceof Error && err.message.length > 0
        ? err.message
        : $i18n.t('circles.form.saveError');
  } finally {
    isSubmitting = false;
  }
}

function isDirty() {
  if (isEditing === true) {
    return (
      formName !== circle?.name ||
      formColor !== circle?.color ||
      formParentId !== circle?.parentCircleId
    );
  }
  return formName.trim() !== '';
}

function handleClose() {
  if (isSubmitting === true) {
    return;
  }

  if (isDirty() === true) {
    shouldShowUnsavedWarning = true;
  } else {
    onClose();
  }
}

function confirmClose() {
  shouldShowUnsavedWarning = false;
  onClose();
}

function cancelClose() {
  shouldShowUnsavedWarning = false;
}

// Escape, the backdrop and the header X all land here: while the unsaved-changes
// question is up they answer it with "keep editing" instead of asking again.
function handleDismiss() {
  if (shouldShowUnsavedWarning === true) {
    cancelClose();
    return;
  }
  handleClose();
}
</script>

{#snippet formFooter()}
  <Button variant="secondary" class="flex-1" onclick={handleClose} disabled={isSubmitting}>
    {$i18n.t('common.cancel')}
  </Button>
  <Button type="submit" form={formId} class="flex-1" loading={isSubmitting}>
    {isEditing ? $i18n.t('circles.form.saveChanges') : $i18n.t('circles.form.createCircle')}
  </Button>
{/snippet}

{#snippet warningFooter()}
  <Button variant="secondary" class="flex-1" onclick={cancelClose}>
    {$i18n.t('subresources.common.keepEditing')}
  </Button>
  <Button variant="caution" class="flex-1" onclick={confirmClose}>
    {$i18n.t('subresources.common.discardChanges')}
  </Button>
{/snippet}

<Modal
  title={isEditing ? $i18n.t('circles.form.title.edit') : $i18n.t('circles.form.title.new')}
  size="md"
  closable={!isSubmitting}
  onClose={handleDismiss}
  footer={shouldShowUnsavedWarning ? warningFooter : formFooter}
>
  {#if shouldShowUnsavedWarning}
    <div class="text-center">
      <ExclamationTriangle class="w-12 h-12 mx-auto text-amber-500 mb-4" strokeWidth="2" />
      <h3 class="{HEADING_CLASSES.sub} mb-2">
        {$i18n.t('subresources.common.unsavedChangesTitle')}
      </h3>
      <p class="text-gray-600 font-body">{$i18n.t('subresources.common.unsavedChanges')}</p>
    </div>
  {:else}
    <form id={formId} onsubmit={handleSubmit} class="space-y-4">
      <!-- Name -->
      <FormInput
        id="circle-name"
        label={$i18n.t('circles.form.name')}
        bind:value={formName}
        placeholder={$i18n.t('circles.form.namePlaceholder')}
        disabled={isSubmitting}
        error={nameError}
        autofocus
        maxlength={100}
        required
      />

      <!-- Color -->
      <fieldset>
        <legend class={FORM_CLASSES.label}>
          {$i18n.t('circles.form.color')}
        </legend>
        <div class="flex flex-wrap gap-2" role="radiogroup" aria-label={$i18n.t('aria.circleColor')}>
          {#each CIRCLE_COLORS as color}
            <button
              type="button"
              onclick={() => formColor = color}
              disabled={isSubmitting}
              class="w-8 h-8 rounded-full border-2 transition-colors {formColor === color ? 'border-gray-800 scale-110' : 'border-transparent hover:border-gray-400'} {FOCUS_RING}"
              style:background-color={color}
              aria-label={$i18n.t('aria.selectColor', { color })}
              aria-pressed={formColor === color}
              title={color}
            ></button>
          {/each}
        </div>
      </fieldset>

      <!-- Parent Circle -->
      <div>
        <label for="parent-circle" class={FORM_CLASSES.label}>
          {$i18n.t('circles.form.parentCircleOptional')}
        </label>
        <select
          id="parent-circle"
          bind:value={formParentId}
          disabled={isSubmitting}
          class={FORM_CLASSES.input}
        >
          <option value={null}>{$i18n.t('circles.form.noParent')}</option>
          {#each getParentOptionsTree() as { circle: parentCircle, depth }}
            <option value={parentCircle.id}>{'\u00A0\u00A0\u00A0'.repeat(depth)}{parentCircle.name}</option>
          {/each}
        </select>
        <p class="mt-1 text-xs font-body text-gray-500">
          {$i18n.t('circles.form.parentHelp')}
        </p>
      </div>

      <!-- Preview -->
      <div>
        <span class={FORM_CLASSES.label}>
          {$i18n.t('circles.form.preview')}
        </span>
        <CircleChip circle={{ id: 'preview', name: formName || $i18n.t('circles.form.defaultName'), color: formColor }} size="md" />
      </div>

      <!-- Error message -->
      {#if formError.length > 0}
        <AlertBanner variant="error">{formError}</AlertBanner>
      {/if}
    </form>
  {/if}
</Modal>
