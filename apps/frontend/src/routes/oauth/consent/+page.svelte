<script lang="ts">
import { onMount } from 'svelte';
import { page } from '$app/stores';
import { getAppContext } from '$lib/app-context.js';
import AlertBanner from '$lib/components/AlertBanner.svelte';
import Button from '$lib/components/ui/Button.svelte';
import PageShell from '$lib/components/ui/PageShell.svelte';
import { createI18n } from '$lib/i18n/create-i18n.js';
import { buildSignedOAuthQuery } from '$lib/oauth/build-signed-oauth-query.js';

const { api, logger } = getAppContext();
const i18n = createI18n();

// The oauth-provider plugin redirects here with the signed authorize query
// (`sig`, `ba_param`, client_id, scope, redirect_uri, ...). The consent request
// sends the signed part back, so the server can verify it.
const oauthQuery = $derived(buildSignedOAuthQuery($page.url.search));
const clientId = $derived($page.url.searchParams.get('client_id') ?? '');
const scopes = $derived(
  ($page.url.searchParams.get('scope') ?? '').split(/\s+/).filter((s) => s.length > 0),
);
// Any client can call itself "Claude"; the host it redirects to after
// consent is the one value it cannot fake. The signed redirect_uri is the
// callback that the authorization server validated against the registration.
const redirectHost = $derived(parseHost($page.url.searchParams.get('redirect_uri') ?? ''));

let clientName = $state('');
let isSubmitting = $state(false);
let error = $state('');

function parseHost(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

// Human-readable descriptions for the standard scopes; unknown scopes fall
// back to showing the raw scope string.
function scopeLabel(scope: string) {
  const key = `oauth.consent.scopes.${scope}`;
  const translated = $i18n.t(key);
  return translated === key ? scope : translated;
}

async function resolveClientName() {
  if (clientId === '') {
    return;
  }
  try {
    const client = await api.oauth.getClient(clientId);
    clientName = client.client_name ?? '';
  } catch (err) {
    // The subtitle falls back to the client id.
    logger.warn({ err }, 'Failed to resolve the OAuth client');
  }
}
onMount(resolveClientName);

async function submitConsent(isAccepted: boolean) {
  if (isSubmitting === true || oauthQuery === undefined) {
    return;
  }
  error = '';
  isSubmitting = true;
  try {
    const consent = await api.oauth.submitConsent(oauthQuery, isAccepted);
    // Full navigation: the callback belongs to the client's origin.
    window.location.href = consent.url;
  } catch (err) {
    logger.warn({ err }, 'Failed to submit the OAuth consent');
    error = $i18n.t('oauth.consent.error');
    isSubmitting = false;
  }
}
</script>

<svelte:head>
	<title>{$i18n.t('oauth.consent.title')} | Freundebuch</title>
</svelte:head>

<PageShell
	width="narrow"
	centered
	title={oauthQuery !== undefined
		? $i18n.t('oauth.consent.title')
		: $i18n.t('oauth.consent.invalidTitle')}
	subtitle={oauthQuery !== undefined
		? $i18n.t('oauth.consent.subtitle', { client: clientName || clientId })
		: undefined}
>
	{#if oauthQuery === undefined}
		<div class="text-center">
			<p class="text-gray-600 font-body mb-6">{$i18n.t('oauth.consent.invalidBody')}</p>
			<Button href="/">{$i18n.t('oauth.consent.backHome')}</Button>
		</div>
	{:else}
		{#if error}
			<div class="mb-6">
				<AlertBanner variant="error">{error}</AlertBanner>
			</div>
		{/if}

		{#if redirectHost !== ''}
			<p class="text-sm font-body text-gray-700 mb-6">
				{$i18n.t('oauth.consent.redirectsTo', { hosts: redirectHost })}
			</p>
		{/if}

		<div class="mb-6">
			<p class="text-sm font-body font-semibold text-gray-700 mb-3">
				{$i18n.t('oauth.consent.permissionsHeading')}
			</p>
			<ul class="space-y-2">
				{#each scopes as scope (scope)}
					<li class="flex items-start gap-2 text-sm font-body text-gray-700">
						<span class="text-forest mt-0.5">✓</span>
						<span>{scopeLabel(scope)}</span>
					</li>
				{/each}
			</ul>
		</div>

		<div class="flex gap-3">
			<Button
				variant="secondary"
				class="flex-1"
				onclick={() => submitConsent(false)}
				disabled={isSubmitting}
			>
				{$i18n.t('oauth.consent.deny')}
			</Button>
			<Button class="flex-1" loading={isSubmitting} onclick={() => submitConsent(true)}>
				{$i18n.t('oauth.consent.allow')}
			</Button>
		</div>
	{/if}
</PageShell>
