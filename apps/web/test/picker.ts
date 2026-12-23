import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, vi } from 'vitest';

const optionNamed = (name: string) =>
  screen.queryAllByRole('option').find((option) => option.textContent?.startsWith(name));

/**
 * Opens a picker, types the exact name of someone or something that many others sort before, and
 * chooses it from a later page. `find` is the stand-in the picker searches with.
 */
export async function pickFromLaterPage(
  picker: { button: RegExp; search: string; find: (text: string, ...rest: never[]) => unknown },
  name: string,
  pagesOn = 1,
): Promise<void> {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: picker.button }));
  await user.type(screen.getByRole('combobox', { name: picker.search }), name);
  // The picker searches a moment after the last key, and then starts again at the first page.
  await waitFor(() => expect(vi.mocked(picker.find).mock.lastCall?.[0]).toBe(name));
  await screen.findByRole('option', { name: new RegExp(`^Area 001 ${name}`) });
  for (let turned = 0; turned < pagesOn; turned += 1) {
    expect(optionNamed(name)).toBeUndefined();
    const last = screen.getAllByRole('option').at(-1)?.textContent;
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await screen.findAllByRole('option');
    expect(screen.getAllByRole('option').at(-1)?.textContent).not.toBe(last);
  }
  const wanted = optionNamed(name);
  expect(wanted).toBeDefined();
  expect(screen.getByRole('button', { name: 'Next page' })).toHaveProperty('disabled', true);
  await user.click(wanted as HTMLElement);
}
