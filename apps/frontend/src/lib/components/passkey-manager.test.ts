import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PasskeyManager from '$lib/components/PasskeyManager.svelte';
import { jsonResponse, restoreFetch, stubFetch } from '$lib/test/fetch-mock.js';
import { fireEvent, screen, waitFor, within } from '$lib/test/render.js';
import { renderWithContext } from '$lib/test/render-with-context.js';

function currentLanguage() {
  return 'en';
}

// i18n returns the key so assertions can target stable label keys.
vi.mock('$lib/i18n/create-i18n.js', () => import('$lib/test/i18n-key-mock.js'));
vi.mock('$lib/i18n/get-current-language.js', () => ({ getCurrentLanguage: currentLanguage }));

const A_PASSKEY = {
  id: 'pk-1',
  name: 'YubiKey',
  deviceType: 'singleDevice',
  createdAt: '2026-01-01T00:00:00.000Z',
};

/** Better Auth answers by path; the delete answer is set per test. */
let deleteAnswer: { success: boolean } | { message: string } = { success: true };

async function answerBetterAuth(input: RequestInfo | URL) {
  const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost');
  if (url.pathname === '/api/auth/passkey/list-user-passkeys') {
    return jsonResponse([A_PASSKEY]);
  }
  if (url.pathname === '/api/auth/passkey/delete-passkey') {
    return 'success' in deleteAnswer
      ? jsonResponse(deleteAnswer)
      : jsonResponse(deleteAnswer, { status: 400 });
  }
  return jsonResponse({}, { status: 404 });
}

const fetchMock = vi.fn(answerBetterAuth);

function deleteRequests() {
  return fetchMock.mock.calls.filter(([input]) =>
    String(input instanceof Request ? input.url : input).includes('/passkey/delete-passkey'),
  );
}

async function openDeleteConfirmation() {
  renderWithContext(PasskeyManager, { props: {} });
  await waitFor(() => expect(screen.getByText('YubiKey')).toBeTruthy());
  await fireEvent.click(screen.getByText('common.delete'));
  return screen.getByRole('dialog');
}

beforeEach(() => {
  vi.clearAllMocks();
  deleteAnswer = { success: true };
  stubFetch(fetchMock);
});

afterEach(() => {
  restoreFetch();
  vi.restoreAllMocks();
});

describe('PasskeyManager', () => {
  describe('deleting a passkey', () => {
    it('deletes a passkey only after the confirmation dialog', async () => {
      const dialog = await openDeleteConfirmation();

      expect(within(dialog).getByText('profile.passkeys.deleteTitle')).toBeTruthy();
      expect(within(dialog).getByText('YubiKey')).toBeTruthy();
      expect(deleteRequests()).toEqual([]);

      await fireEvent.click(within(dialog).getByText('common.delete'));
      await waitFor(() => expect(deleteRequests()).toHaveLength(1));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    it('keeps the passkey when the dialog is cancelled', async () => {
      const dialog = await openDeleteConfirmation();

      await fireEvent.click(within(dialog).getByText('common.cancel'));
      expect(deleteRequests()).toEqual([]);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('keeps the dialog open and shows the reason when deletion fails', async () => {
      deleteAnswer = { message: 'still in use' };
      const dialog = await openDeleteConfirmation();

      await fireEvent.click(within(dialog).getByText('common.delete'));

      await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('still in use'));
      expect(screen.getByRole('dialog')).toBeTruthy();
    });
  });
});
