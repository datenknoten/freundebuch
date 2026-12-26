import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FriendForm from '$lib/components/friends/FriendForm.svelte';
import { aFriend } from '$lib/test/fixtures.js';
import { useLanguage } from '$lib/test/locale.js';
import { control, fireEvent, labelFor, screen, tick, waitFor, within } from '$lib/test/render.js';
import { renderWithContext } from '$lib/test/render-with-context.js';
import { createTestAppContext } from '$lib/test/test-app-context.js';
import type { FriendResponse } from '$shared';

const navigation = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock('$app/navigation', () => navigation);

function renderFriendForm(friend?: FriendResponse) {
  const context = createTestAppContext();
  const deletePhoto = vi.spyOn(context.stores.friends, 'deletePhoto').mockResolvedValue(undefined);
  const updateFriend = vi
    .spyOn(context.stores.friends, 'updateFriend')
    .mockResolvedValue(friend ?? aFriend());
  renderWithContext(FriendForm, { props: { friend }, context });
  return { deletePhoto, updateFriend };
}

const ADA_WITH_PHOTO = aFriend({ id: 'f1', displayName: 'Ada', photoUrl: '/photos/ada.jpg' });

describe('FriendForm', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await useLanguage('en');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('fields', () => {
    it('gives every field a label and marks display name required outside the placeholder', () => {
      renderFriendForm();

      for (const id of [
        'namePrefix',
        'nameFirst',
        'nameMiddle',
        'nameLast',
        'nameSuffix',
        'maidenName',
        'displayName',
        'nickname',
        'metDate',
        'metLocation',
      ]) {
        expect(labelFor(id).trim().length).toBeGreaterThan(0);
      }

      const displayName = control('displayName');
      expect(displayName.required).toBe(true);
      expect(displayName).toHaveProperty('placeholder', '');
      expect(labelFor('displayName')).toContain('*');
    });

    it('renders its labels in the active language', async () => {
      await useLanguage('de');
      renderFriendForm();

      expect(labelFor('displayName')).toContain('Anzeigename');
      expect(labelFor('nameFirst')).toContain('Vorname');
    });
  });

  describe('display name', () => {
    it('mirrors the name parts into the display name until it is written by hand', async () => {
      renderFriendForm();
      const display = control('displayName');

      await fireEvent.input(control('nameFirst'), { target: { value: 'Ada' } });
      await tick();
      expect(display.value).toBe('Ada');

      await fireEvent.input(control('nameLast'), { target: { value: 'Lovelace' } });
      await tick();
      expect(display.value).toBe('Ada Lovelace');

      await fireEvent.input(display, { target: { value: 'The Countess' } });
      await fireEvent.input(control('nameLast'), { target: { value: 'Byron' } });
      await tick();
      expect(display.value).toBe('The Countess');

      // Clearing the hand-written name hands control back to the parts.
      await fireEvent.input(display, { target: { value: '' } });
      await fireEvent.input(control('nameLast'), { target: { value: 'King' } });
      await tick();
      expect(display.value).toBe('Ada King');
    });

    it('keeps a saved display name that differs from its name parts', () => {
      renderFriendForm(
        aFriend({ id: 'f1', displayName: 'Ada', nameFirst: 'Augusta', nameLast: 'Lovelace' }),
      );

      expect(control('displayName').value).toBe('Ada');
    });
  });

  describe('photo removal', () => {
    it('asks before removing the photo, which the server deletes immediately', async () => {
      const { deletePhoto } = renderFriendForm(ADA_WITH_PHOTO);

      await fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
      expect(deletePhoto).not.toHaveBeenCalled();

      const dialog = screen.getByRole('dialog');
      await fireEvent.click(within(dialog).getByRole('button', { name: 'Remove photo' }));
      await waitFor(() => expect(deletePhoto).toHaveBeenCalledWith('f1'));
    });

    it('keeps the dialog open with the reason when the delete fails', async () => {
      const { deletePhoto } = renderFriendForm(ADA_WITH_PHOTO);
      deletePhoto.mockRejectedValueOnce(new Error('Storage is read-only'));

      await fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
      const dialog = screen.getByRole('dialog');
      await fireEvent.click(within(dialog).getByRole('button', { name: 'Remove photo' }));

      await waitFor(() =>
        expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toContain(
          'Storage is read-only',
        ),
      );
    });
  });

  describe('deceased', () => {
    const DECEASED_IN_2015 = aFriend({
      id: 'f1',
      displayName: 'Ada',
      isDeceased: true,
      deceasedDate: '2015-01-01',
      deceasedDatePrecision: 'year',
    });

    function save() {
      return fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    }

    it('sends the saved date of death back with its precision', async () => {
      const { updateFriend } = renderFriendForm(DECEASED_IN_2015);

      await save();

      await waitFor(() =>
        expect(updateFriend).toHaveBeenCalledWith(
          'f1',
          expect.objectContaining({ deceased: { date: '2015-01-01', datePrecision: 'year' } }),
        ),
      );
    });

    it('clears the state when the checkbox is unchecked', async () => {
      const { updateFriend } = renderFriendForm(DECEASED_IN_2015);

      await fireEvent.click(control('isDeceased'));
      await save();

      await waitFor(() =>
        expect(updateFriend).toHaveBeenCalledWith(
          'f1',
          expect.objectContaining({ deceased: null }),
        ),
      );
    });

    it('refuses to save an incomplete date', async () => {
      const { updateFriend } = renderFriendForm(DECEASED_IN_2015);

      await fireEvent.input(control('deceasedYear'), { target: { value: '' } });
      await save();

      await waitFor(() =>
        expect(screen.getByRole('alert').textContent).toContain(
          'Please enter a complete date of death',
        ),
      );
      expect(updateFriend).not.toHaveBeenCalled();
    });

    it('sends a changed month with month precision', async () => {
      const { updateFriend } = renderFriendForm(
        aFriend({
          id: 'f1',
          displayName: 'Ada',
          isDeceased: true,
          deceasedDate: '2015-03-01',
          deceasedDatePrecision: 'month',
        }),
      );

      await fireEvent.change(control('deceasedMonth'), { target: { value: '7' } });
      await save();

      await waitFor(() =>
        expect(updateFriend).toHaveBeenCalledWith(
          'f1',
          expect.objectContaining({ deceased: { date: '2015-07-01', datePrecision: 'month' } }),
        ),
      );
    });

    it('sends an exact date with day precision', async () => {
      const { updateFriend } = renderFriendForm(
        aFriend({
          id: 'f1',
          displayName: 'Ada',
          isDeceased: true,
          deceasedDate: '2015-03-14',
          deceasedDatePrecision: 'day',
        }),
      );

      await fireEvent.input(control('deceasedDay'), { target: { value: '2015-03-15' } });
      await save();

      await waitFor(() =>
        expect(updateFriend).toHaveBeenCalledWith(
          'f1',
          expect.objectContaining({ deceased: { date: '2015-03-15', datePrecision: 'day' } }),
        ),
      );
    });

    it('asks for a month after switching from year to month precision', async () => {
      const { updateFriend } = renderFriendForm(DECEASED_IN_2015);

      await fireEvent.change(control('deceasedPrecision'), { target: { value: 'month' } });
      await save();

      await waitFor(() =>
        expect(screen.getByRole('alert').textContent).toContain(
          'Please enter a complete date of death',
        ),
      );
      expect(updateFriend).not.toHaveBeenCalled();
    });

    it('refuses a date of death in the future', async () => {
      const { updateFriend } = renderFriendForm(DECEASED_IN_2015);

      await fireEvent.input(control('deceasedYear'), { target: { value: '2999' } });
      await save();

      await waitFor(() =>
        expect(screen.getByRole('alert').textContent).toContain(
          'The date of death cannot be in the future.',
        ),
      );
      expect(updateFriend).not.toHaveBeenCalled();
    });

    it('is not offered when creating a friend', () => {
      renderFriendForm();

      expect(document.querySelector('#isDeceased')).toBeNull();
    });
  });
});
