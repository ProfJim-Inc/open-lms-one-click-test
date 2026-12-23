import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resetNavigation } from '../../../../../../test/next-navigation';
import { aMember, aUnit } from '../../../../../../test/org-units';
import { show } from '../../../../../../test/org-screen';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../_actions/actions', () => ({
  changeUnitAction: vi.fn(),
  changeMemberAction: vi.fn(),
}));

const SOUTH = aUnit({ name: 'South', memberCount: 30 });
const people = (count: number) =>
  Array.from({ length: count }, (_, n) =>
    aMember({
      displayName: `Person ${String(n + 1).padStart(2, '0')}`,
      email: `p${n}@example.org`,
    }),
  );
const rows = () =>
  within(screen.getByRole('list', { name: 'People in this unit' })).getAllByRole('listitem');

beforeEach(() => resetNavigation('/admin/organisation'));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('moves the keyboard to the first new person when "Show more people" loads the last page', async () => {
  const { user } = show([SOUTH], { unit: SOUTH, members: people(30) });
  expect(rows()).toHaveLength(25);
  await user.click(screen.getByRole('button', { name: 'Show more people' }));
  await waitFor(() => expect(rows()).toHaveLength(30));
  expect(screen.queryByRole('button', { name: 'Show more people' })).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Person 26' }));
});
