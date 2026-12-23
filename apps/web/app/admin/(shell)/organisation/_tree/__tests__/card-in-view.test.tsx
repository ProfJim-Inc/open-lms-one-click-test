import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetNavigation } from '../../../../../../test/next-navigation';
import { aUnit } from '../../../../../../test/org-units';
import { row, show } from '../../../../../../test/org-screen';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../_actions/actions', () => ({ changeUnitAction: vi.fn() }));

const NORTH = aUnit({ name: 'North' });
const SOUTH = aUnit({ name: 'South' });
const cardPart = (): HTMLElement => {
  const part = document.querySelector<HTMLElement>('[data-part="unit"]');
  if (!part) {
    throw new Error('The unit card has no place on the page.');
  }
  return part;
};

beforeEach(() => resetNavigation('/admin/organisation'));
afterEach(cleanup);

describe('the card of the chosen unit, beside a long tree', () => {
  it('stays in view while the tree scrolls, and scrolls by itself when it is the taller', () => {
    show([NORTH, SOUTH], { unit: NORTH });
    const { position, overflowY } = getComputedStyle(cardPart());
    expect([position, overflowY]).toEqual(['sticky', 'auto']);
  });

  it('starts another unit at the top of its card, wherever the last was scrolled to', async () => {
    const { user } = show([NORTH, SOUTH], { unit: NORTH });
    cardPart().scrollTop = 240;
    await user.click(row('South'));
    await waitFor(() => expect(screen.getByRole('region', { name: 'South' })).toBeTruthy());
    expect(cardPart().scrollTop).toBe(0);
  });

  it('keeps the keyboard on the row that was chosen', async () => {
    const { user } = show([NORTH, SOUTH], { unit: NORTH });
    row('North').focus();
    await user.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(screen.getByRole('region', { name: 'South' })).toBeTruthy());
    expect(document.activeElement).toBe(row('South'));
  });
});
