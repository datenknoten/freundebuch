<script lang="ts">
import Calendar from 'svelte-heros-v2/Calendar.svelte';
import AlertBanner from '$lib/components/AlertBanner.svelte';
import FriendAvatar from '$lib/components/friends/FriendAvatar.svelte';
import Button from '$lib/components/ui/Button.svelte';
import { CHIP_CLASSES } from '$lib/components/ui/chip-classes.js';
import EmptyState from '$lib/components/ui/EmptyState.svelte';
import { HEADING_CLASSES } from '$lib/components/ui/heading-classes.js';
import { SURFACE_CLASSES } from '$lib/components/ui/surface-classes.js';
import { createI18n } from '$lib/i18n/create-i18n.js';
import { formatLocalDate } from '$lib/i18n/format-date.js';
import type { DateType, UpcomingDateResponse } from '$shared';

const i18n = createI18n();

interface Props {
  /** Upcoming dates to display (fetched by the parent dashboard). */
  upcomingDates?: UpcomingDateResponse[];
  isLoading?: boolean;
  error?: string | null;
  /** Called when the user retries after an error. */
  onRetry?: () => void;
  days?: number;
  limit?: number;
}

let {
  upcomingDates = [],
  isLoading = false,
  error = null,
  onRetry,
  days = 30,
  limit = 10,
}: Props = $props();

function formatDateType(type: DateType) {
  const typeKeys: Record<DateType, string> = {
    birthday: 'dashboard.dateLabels.birthday',
    anniversary: 'dashboard.dateLabels.anniversary',
    other: 'dashboard.dateLabels.date',
  };
  const label = $i18n.t(typeKeys[type]);
  return label !== '' ? label : type;
}

function formatDate(dateValue: string) {
  try {
    return formatLocalDate(dateValue, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return dateValue;
  }
}

function formatDaysUntil(daysUntil: number) {
  if (daysUntil === 0) {
    return $i18n.t('dashboard.timeLabels.today');
  } else if (daysUntil === 1) {
    return $i18n.t('dashboard.timeLabels.tomorrow');
  } else if (daysUntil <= 7) {
    return $i18n.t('dashboard.timeLabels.inDays', { count: daysUntil });
  } else if (daysUntil <= 14) {
    return $i18n.t('dashboard.timeLabels.nextWeek');
  } else {
    return $i18n.t('dashboard.timeLabels.inDays', { count: daysUntil });
  }
}

/**
 * Tone of the countdown chip. `amber-warm` is the palette's "needs attention
 * soon" accent and has no `CHIP_CLASSES` tone of its own.
 */
function getDaysUntilClass(daysUntil: number) {
  if (daysUntil === 0) {
    return CHIP_CLASSES.forest;
  } else if (daysUntil <= 7) {
    return 'bg-amber-warm/30 text-forest';
  } else {
    return CHIP_CLASSES.neutral;
  }
}
</script>

<div class={SURFACE_CLASSES.page}>
  <h2 class="{HEADING_CLASSES.widget} mb-4">{$i18n.t('dashboard.upcomingDates')}</h2>

  {#if isLoading}
    <div class="animate-pulse space-y-3">
      {#each Array(3) as _}
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 bg-gray-200 rounded-full"></div>
          <div class="flex-1">
            <div class="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
            <div class="h-3 bg-gray-200 rounded w-1/2"></div>
          </div>
        </div>
      {/each}
    </div>
  {:else if error}
    <AlertBanner variant="error">{error}</AlertBanner>
    {#if onRetry}
      <Button variant="ghostAccent" size="sm" class="mt-3" onclick={onRetry}>
        {$i18n.t('common.retry')}
      </Button>
    {/if}
  {:else if upcomingDates.length === 0}
    <EmptyState
      icon={Calendar}
      title={$i18n.t('dashboard.noUpcomingDates', { days })}
      description={$i18n.t('dashboard.addBirthdays')}
    />
  {:else}
    <div class="space-y-3">
      {#each upcomingDates as date (date.id)}
        <a
          href="/friends/{date.friend.id}"
          class="flex items-center gap-3 p-2 -mx-2 rounded-lg hover:bg-gray-50 transition-colors"
        >
          <FriendAvatar
            displayName={date.friend.displayName}
            photoUrl={date.friend.photoThumbnailUrl}
            size="sm"
          />
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-body font-medium text-gray-900 truncate">
                {date.friend.displayName}
              </span>
              <span class="{CHIP_CLASSES.base} {getDaysUntilClass(date.daysUntil)}">
                {formatDaysUntil(date.daysUntil)}
              </span>
            </div>
            <div class="text-sm text-gray-500 font-body">
              {formatDateType(date.dateType)}
              {#if date.label} - {date.label}{/if}
              <span class="mx-1">&#183;</span>
              {formatDate(date.dateValue)}
            </div>
          </div>
        </a>
      {/each}
    </div>

    {#if upcomingDates.length >= limit}
      <div class="mt-4 pt-4 border-t border-gray-100 text-center">
        <a href="/friends" class="text-sm text-forest hover:text-forest-light font-body">
          {$i18n.t('dashboard.viewAllFriends')}
        </a>
      </div>
    {/if}
  {/if}
</div>
