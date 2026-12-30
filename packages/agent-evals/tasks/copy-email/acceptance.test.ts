import { afterEach, describe, expect, it, vi } from 'vitest';
import EmailRow from '$lib/components/friends/subresources/EmailRow.svelte';
import de from '$lib/i18n/locales/de.json';
import { anEmail } from '$lib/test/fixtures.js';
import { useLanguage } from '$lib/test/locale.js';
import { cleanup, fireEvent, render, screen, waitFor } from '$lib/test/render.js';

const ADDRESS = 'ada@example.com';

function renderRow() {
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  render(EmailRow, {
    email: anEmail({ emailAddress: ADDRESS }),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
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
    const writeText = renderRow();

    await fireEvent.click(screen.getAllByRole('button', { name: /copy/i })[0] as HTMLElement);

    expect(writeText).toHaveBeenCalledWith(ADDRESS);
    await waitFor(expectConfirmation);
  });

  it('names the button in German', async () => {
    await useLanguage('de');
    const writeText = renderRow();
    // The row renders twice and also has edit and delete buttons.
    const others = [de.subresources.email.editAria, de.subresources.email.deleteAria];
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
