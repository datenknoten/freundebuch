<script lang="ts">
import { goto } from '$app/navigation';
import { getAppContext } from '$lib/app-context.js';
import AlertBanner from '$lib/components/AlertBanner.svelte';
import Button from '$lib/components/ui/Button.svelte';
import FormInput from '$lib/components/ui/FormInput.svelte';
import { FORM_CLASSES } from '$lib/components/ui/form-classes.js';
import { createI18n } from '$lib/i18n/create-i18n.js';

const { auth, instance } = getAppContext().stores;

const i18n = createI18n();

let email = $state('');
let password = $state('');
let confirmPassword = $state('');
let isLoading = $state(false);
let error = $state('');

async function handleSubmit(e: SubmitEvent) {
  e.preventDefault();
  error = '';

  // Client-side validation
  if (password !== confirmPassword) {
    error = $i18n.t('auth.register.error.passwordMismatch');
    return;
  }

  if (password.length < 8) {
    error = $i18n.t('auth.register.error.weakPassword');
    return;
  }

  isLoading = true;

  try {
    await auth.register(email, password);
    // The first account can close registration.
    void instance.refresh();
    await goto('/');
  } catch (err) {
    error =
      err instanceof Error && err.message !== ''
        ? err.message
        : $i18n.t('auth.register.error.generic');
    isLoading = false;
  }
}
</script>

<form onsubmit={handleSubmit} class="space-y-6">
	{#if error.length > 0}
		<AlertBanner variant="error">{error}</AlertBanner>
	{/if}

	<FormInput
		id="email"
		type="email"
		label={$i18n.t('auth.register.emailAddress')}
		bind:value={email}
		placeholder={$i18n.t('auth.register.emailPlaceholder')}
		autocomplete="email"
		disabled={isLoading}
		required
		autofocus
	/>

	<FormInput
		id="password"
		type="password"
		label={$i18n.t('auth.register.password')}
		bind:value={password}
		placeholder="••••••••"
		autocomplete="new-password"
		minlength={8}
		helper={$i18n.t('auth.passwordHelp')}
		disabled={isLoading}
		required
	/>

	<FormInput
		id="confirm-password"
		type="password"
		label={$i18n.t('auth.register.confirmPassword')}
		bind:value={confirmPassword}
		placeholder="••••••••"
		autocomplete="new-password"
		minlength={8}
		helper={$i18n.t('auth.passwordHelp')}
		disabled={isLoading}
		required
	/>

	<div class="flex items-start gap-2">
		<input type="checkbox" id="terms" required class="{FORM_CLASSES.checkbox} mt-1" />
		<label for="terms" class={FORM_CLASSES.checkboxLabel}>
			{$i18n.t('auth.register.termsAgree')}
			<a href="/terms" class="font-semibold text-forest hover:text-forest-light">
				{$i18n.t('auth.register.termsOfService')}
			</a>
			{$i18n.t('auth.register.and')}
			<a href="/privacy" class="font-semibold text-forest hover:text-forest-light">
				{$i18n.t('auth.register.privacyPolicy')}
			</a>
		</label>
	</div>

	<Button type="submit" block loading={isLoading}>
		{$i18n.t('auth.register.submit')}
	</Button>

	<p class="text-center text-sm font-body text-gray-600">
		{$i18n.t('auth.register.hasAccount')}
		<a href="/auth/login" class="font-semibold text-forest hover:text-forest-light">
			{$i18n.t('auth.register.loginLink')}
		</a>
	</p>
</form>
