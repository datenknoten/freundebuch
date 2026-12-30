<script lang="ts">
import { createI18n } from '$lib/i18n/create-i18n.js';

const i18n = createI18n();

interface Props {
  email: string;
  size?: 'sm' | 'md';
}

let { email, size = 'md' }: Props = $props();

function getInitial(email: string) {
  const localPart = email.split('@')[0];
  if (localPart === undefined || localPart === '') {
    return '?';
  }
  return localPart.charAt(0).toUpperCase();
}

const sizeClasses = {
  sm: 'w-8 h-8 text-sm',
  md: 'w-10 h-10 text-base',
};

const initial = $derived(getInitial(email));
</script>

<div
  class="rounded-full bg-sage flex items-center justify-center text-gray-900 font-heading font-bold {sizeClasses[size]}"
  role="img"
  aria-label={$i18n.t('aria.userAvatarFor', { email })}
>
  {initial}
</div>
