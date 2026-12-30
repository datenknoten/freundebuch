import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DateRow from '$lib/components/friends/subresources/DateRow.svelte';
import en from '$lib/i18n/locales/en.json';
import { aFriendDate } from '$lib/test/fixtures.js';
import { itemAt } from '$lib/test/item-at.js';
import { useLanguage } from '$lib/test/locale.js';
import { fireEvent, render, screen } from '$lib/test/render.js';

const strings = en.subresources;

// The component formats in the app language, so `useLanguage` decides the month names.
//
// Renders twice (mobile + desktop), so queries use *All*.
describe('DateRow', () => {
  const props = { onEdit: vi.fn(), onDelete: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    await useLanguage('en');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('year visibility', () => {
    it('shows the year when it is known', () => {
      render(DateRow, {
        ...props,
        date: aFriendDate({ dateValue: '1990-05-15', yearKnown: true, dateType: 'birthday' }),
      });

      expect(screen.getAllByText(/1990/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(strings.date.types.birthday).length).toBeGreaterThan(0);
    });

    it('omits the year when it is unknown', () => {
      render(DateRow, {
        ...props,
        date: aFriendDate({ dateValue: '1990-05-15', yearKnown: false }),
      });

      expect(screen.queryByText(/1990/)).toBeNull();
    });
  });

  describe('type label localisation', () => {
    it('takes the label from the active locale bundle', async () => {
      await useLanguage('de');
      render(DateRow, {
        ...props,
        date: aFriendDate({ dateValue: '1990-05-15', dateType: 'anniversary' }),
      });

      expect(screen.getAllByText('Jahrestag').length).toBeGreaterThan(0);
      expect(screen.queryByText(strings.date.types.anniversary)).toBeNull();
    });
  });

  describe('locale formatting', () => {
    // Full rendered strings, so a wrong option (numeric instead of long month,
    // say) fails rather than slipping past a loose regex.
    it.each([
      { language: 'en', withYear: 'May 15, 1990', withoutYear: 'May 15' },
      { language: 'de', withYear: '15. Mai 1990', withoutYear: '15. Mai' },
    ] as const)('renders dates in $language', async ({ language, withYear, withoutYear }) => {
      await useLanguage(language);
      const { unmount } = render(DateRow, {
        ...props,
        date: aFriendDate({ dateValue: '1990-05-15', yearKnown: true }),
      });

      expect(screen.getAllByText(withYear).length).toBeGreaterThan(0);
      unmount();

      render(DateRow, {
        ...props,
        date: aFriendDate({ dateValue: '1990-05-15', yearKnown: false }),
      });

      expect(screen.getAllByText(withoutYear).length).toBeGreaterThan(0);
    });
  });

  describe('row actions', () => {
    it('invokes onEdit and onDelete from the row actions', async () => {
      const onEdit = vi.fn();
      const onDelete = vi.fn();
      render(DateRow, { date: aFriendDate(), onEdit, onDelete });

      await fireEvent.click(itemAt(screen.getAllByLabelText(strings.date.editAria), 0));
      await fireEvent.click(itemAt(screen.getAllByLabelText(strings.date.deleteAria), 0));

      expect(onEdit).toHaveBeenCalledTimes(1);
      expect(onDelete).toHaveBeenCalledTimes(1);
    });
  });
});
