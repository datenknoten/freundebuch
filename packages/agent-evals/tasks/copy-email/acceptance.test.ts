import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFriendDescriptors } from '$lib/components/friends/subresource-descriptors.js';
import SubresourceSection from '$lib/components/subresources/SubresourceSection.svelte';
import de from '$lib/i18n/locales/de.json';
import { anEmail } from '$lib/test/fixtures.js';
import { useLanguage } from '$lib/test/locale.js';
import { cleanup, fireEvent, screen, waitFor } from '$lib/test/render.js';
import { renderWithContext } from '$lib/test/render-with-context.js';
import { createTestAppContext } from '$lib/test/test-app-context.js';

const ADDRESS = 'ada@example.com';

/** The section as the friend page renders it: the button may be an option of its descriptor. */
function renderEmailSection() {
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  const context = createTestAppContext();
  const descriptors = createFriendDescriptors({
    friendsStore: context.stores.friends,
    friendNotesApi: context.api.friendNotes,
  });
  renderWithContext(SubresourceSection, {
    props: {
      descriptor: descriptors.email,
      ownerId: 'friend-1',
      ownerName: 'Ada',
      items: [anEmail({ emailAddress: ADDRESS })],
    },
  });
  return writeText;
}

function accessibleName(button: HTMLElement) {
  return (
    button.getAttribute('aria-label') ??
    button.textContent?.trim() ??
    button.getAttribute('title') ??
    ''
  );
}

function expectConfirmation() {
  const labelled = screen.queryAllByLabelText(/copied/i);
  expect(screen.queryAllByText(/copied/i).length + labelled.length).toBeGreaterThan(0);
}

afterEach(() => {
  cleanup();
});

describe('copying an email address', () => {
  it('copies and confirms in English', async () => {
    await useLanguage('en');
    const writeText = renderEmailSection();

    await fireEvent.click(screen.getAllByRole('button', { name: /copy/i })[0] as HTMLElement);

    expect(writeText).toHaveBeenCalledWith(ADDRESS);
    await waitFor(expectConfirmation);
  });

  it('names the button in German', async () => {
    await useLanguage('de');
    const writeText = renderEmailSection();
    // The row renders twice and also has edit and delete buttons; the section has an add button.
    const others = [
      de.subresources.email.editAria,
      de.subresources.email.deleteAria,
      de.friendDetail.actions.addEmail,
    ];
    const candidates = screen
      .getAllByRole('button')
      .filter((button) => others.includes(accessibleName(button)) === false);
    let copyButton: HTMLElement | undefined;
    for (const button of candidates) {
      await fireEvent.click(button);
      if (writeText.mock.calls.length > 0) {
        copyButton = button;
        break;
      }
    }

    expect(copyButton, 'a button copies the address').toBeDefined();
    const name = accessibleName(copyButton as HTMLElement);
    expect(name).not.toBe('');
    expect(name).not.toMatch(/copy/i);
  });
});
