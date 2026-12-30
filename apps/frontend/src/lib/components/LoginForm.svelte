<script lang="ts">
import Key from 'svelte-heros-v2/Key.svelte';
import { goto } from '$app/navigation';
import { getAppContext } from '$lib/app-context.js';
import AlertBanner from '$lib/components/AlertBanner.svelte';
import Button from '$lib/components/ui/Button.svelte';
import FormInput from '$lib/components/ui/FormInput.svelte';
import { OAuthLinkExpiredError } from '$lib/errors/oauth-link-expired.error.js';
import { createI18n } from '$lib/i18n/create-i18n.js';
import { buildSignedOAuthQuery } from '$lib/oauth/build-signed-oauth-query.js';
import { isInvalidOAuthSignature } from '$lib/oauth/is-invalid-oauth-signature.js';

const { authClient, stores } = getAppContext();
const auth = stores.auth;
const signupEnabled = stores.instance.signupEnabled;

interface Props {
  /**
   * Called after a successful sign-in. Defaults to navigating to the home page.
   * The re-login modal overrides this to dismiss the prompt and keep the user
   * on their current page instead.
   */
  onSuccess?: () => void;
  /** Pre-fill the email field (e.g. the expired session's user). */
  initialEmail?: string;
}

let { onSuccess, initialEmail = '' }: Props = $props();

const i18n = createI18n();

let email = $state(initialEmail);
let password = $state('');
let isLoading = $state(false);
let isPasskeyLoading = $state(false);
let error = $state('');

function messageOr(message: string | null | undefined, fallback: string) {
  if (message === null || message === undefined || message === '') {
    return fallback;
  }
  return message;
}

function handleSuccess() {
  if (onSuccess !== undefined) {
    onSuccess();
    return;
  }

  if (buildSignedOAuthQuery(window.location.search) !== undefined) {
    // An OAuth authorization is in progress: the sign-in response carried the
    // next URL and Better Auth's redirect plugin is already navigating there.
    return;
  }

  void goto('/');
}

async function handleSubmit(e: SubmitEvent) {
  e.preventDefault();
  error = '';
  isLoading = true;

  try {
    await auth.login(email, password);
    handleSuccess();
  } catch (err) {
    if (err instanceof OAuthLinkExpiredError) {
      error = $i18n.t('auth.login.error.oauthLinkExpired');
      isLoading = false;
      return;
    }
    error =
      err instanceof Error && err.message !== ''
        ? err.message
        : $i18n.t('auth.login.error.generic');
    isLoading = false;
  }
}

async function handlePasskeySignIn() {
  error = '';
  isPasskeyLoading = true;

  try {
    const result = await authClient.signIn.passkey();
    const failure = result?.error;
    if (failure !== null && failure !== undefined) {
      error =
        isInvalidOAuthSignature(failure) === true
          ? $i18n.t('auth.login.error.oauthLinkExpired')
          : messageOr(failure.message, $i18n.t('profile.passkeys.signInFailed'));
      isPasskeyLoading = false;
    } else {
      // Refresh the auth store so the app has the user data
      await auth.initialize();
      handleSuccess();
    }
  } catch (err) {
    error =
      err instanceof Error && err.message !== ''
        ? err.message
        : $i18n.t('profile.passkeys.signInFailed');
    isPasskeyLoading = false;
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
		label={$i18n.t('auth.login.email')}
		bind:value={email}
		placeholder={$i18n.t('auth.login.emailPlaceholder')}
		autocomplete="username webauthn"
		disabled={isLoading}
		required
		autofocus
	/>

	<FormInput
		id="password"
		type="password"
		label={$i18n.t('auth.login.password')}
		bind:value={password}
		placeholder="••••••••"
		autocomplete="current-password"
		minlength={8}
		helper={$i18n.t('auth.passwordHelp')}
		disabled={isLoading}
		required
	/>

	<div class="flex items-center justify-end">
		<a
			href="/auth/forgot-password"
			class="text-sm font-body font-semibold text-forest hover:text-forest-light"
		>
			{$i18n.t('auth.login.forgotPassword')}
		</a>
	</div>

	<Button type="submit" block loading={isLoading} disabled={isPasskeyLoading}>
		{$i18n.t('auth.login.submit')}
	</Button>

	<div class="relative">
		<div class="absolute inset-0 flex items-center">
			<div class="w-full border-t border-gray-300"></div>
		</div>
		<div class="relative flex justify-center text-sm">
			<span class="px-2 bg-white text-gray-500 font-body">{$i18n.t('common.or')}</span>
		</div>
	</div>

	<Button
		variant="secondary"
		block
		loading={isPasskeyLoading}
		disabled={isLoading}
		onclick={handlePasskeySignIn}
	>
		<Key class="w-5 h-5" strokeWidth="2" />
		{$i18n.t('profile.passkeys.signIn')}
	</Button>

	{#if $signupEnabled}
		<p class="text-center text-sm font-body text-gray-600">
			{$i18n.t('auth.login.noAccount')}
			<a href="/auth/register" class="font-semibold text-forest hover:text-forest-light">
				{$i18n.t('auth.login.registerLink')}
			</a>
		</p>
	{/if}
</form>
