<script lang="ts">
import type { PhoneData } from '$lib/api/phone-data.js';
import { createDirtyTracker } from '$lib/components/ui/dirty-tracker.svelte.js';
import FormCheckbox from '$lib/components/ui/FormCheckbox.svelte';
import FormInput from '$lib/components/ui/FormInput.svelte';
import FormSelect from '$lib/components/ui/FormSelect.svelte';
import { createI18n } from '$lib/i18n/create-i18n.js';
import type { PhoneResponse, PhoneType } from '$shared';

const i18n = createI18n();

interface Props {
  initialData?: PhoneResponse;
  defaultPrimary?: boolean;
  disabled?: boolean;
  onchange?: () => void;
}

let { initialData, defaultPrimary, disabled = false, onchange }: Props = $props();

// Form state - initialize with functions to capture initial values
let phoneNumber = $state((() => initialData?.phoneNumber ?? '')());
let phoneType = $state<PhoneType>((() => initialData?.phoneType ?? 'mobile')());
let label = $state((() => initialData?.label ?? '')());
let isPrimary = $state((() => initialData?.isPrimary ?? defaultPrimary ?? false)());

function trackDirtyFields() {
  phoneNumber;
  phoneType;
  label;
  isPrimary;
}

createDirtyTracker(trackDirtyFields, () => onchange);

const phoneTypeOptions = $derived([
  { value: 'mobile' as const, label: $i18n.t('subresources.phone.types.mobile') },
  { value: 'home' as const, label: $i18n.t('subresources.phone.types.home') },
  { value: 'work' as const, label: $i18n.t('subresources.phone.types.work') },
  { value: 'fax' as const, label: $i18n.t('subresources.phone.types.fax') },
  { value: 'other' as const, label: $i18n.t('subresources.phone.types.other') },
]);

export function getData() {
  const trimmedLabel = label.trim();
  return {
    phoneNumber: phoneNumber.trim(),
    phoneType,
    label: trimmedLabel === '' ? undefined : trimmedLabel,
    isPrimary,
  } satisfies PhoneData;
}

export function isValid() {
  return phoneNumber.trim().length > 0;
}
</script>

<div class="space-y-4">
  <FormInput
    id="phone-number"
    label={$i18n.t('subresources.phone.phoneNumber')}
    bind:value={phoneNumber}
    type="tel"
    {disabled}
    placeholder={$i18n.t('subresources.phone.placeholder.number')}
    required
    autofocus
  />

  <FormSelect
    id="phone-type"
    label={$i18n.t('subresources.common.type')}
    bind:value={phoneType}
    options={phoneTypeOptions}
    {disabled}
  />

  <FormInput
    id="phone-label"
    label={$i18n.t('subresources.common.label')}
    bind:value={label}
    {disabled}
    placeholder={$i18n.t('subresources.phone.placeholder.label')}
    optional
    optionalText={$i18n.t('common.optional')}
  />

  <FormCheckbox
    id="phone-primary"
    label={$i18n.t('subresources.phone.primaryPhone')}
    bind:checked={isPrimary}
    {disabled}
  />
</div>
