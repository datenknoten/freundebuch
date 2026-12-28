<script lang="ts">
import { getAppContext } from '$lib/app-context.js';
import { createI18n } from '$lib/i18n/i18n.js';

const demoMode = getAppContext().stores.instance.demoMode;

const i18n = createI18n();
</script>

{#if $demoMode === true}
  <div role="status" class="bg-amber-50 border-b border-amber-200 text-amber-900 text-sm font-body px-4 py-2 text-center">
    {$i18n.t('demo.banner')}
    <a href="https://gitlab.com/datenknoten/freundebuch#try-the-demo" target="_blank" rel="noopener noreferrer" class="underline">{$i18n.t('demo.loginDetails')}</a>
  </div>
{/if}
