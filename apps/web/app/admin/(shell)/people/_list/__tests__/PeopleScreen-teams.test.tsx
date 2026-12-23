import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_FACTS } from '../../../../../../test/people';
import { renderInTheme } from '../../../../../../test/render';
import type { ListView } from '../load';
import { PeopleScreen } from '../PeopleScreen';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin/people',
}));

const VIEW: ListView = {
  kind: 'people',
  state: { q: null, status: null, role: null, after: null },
  people: [
    {
      id: '11111111-1111-4111-8111-111111111101',
      name: 'Asha Rao',
      email: 'asha.rao@example.org',
      status: 'active',
      roles: [],
      invitable: false,
      invite: null,
      ...NO_FACTS,
    },
    // Still to sign in: a person who may invite gets a menu on this row.
    {
      id: '11111111-1111-4111-8111-111111111102',
      name: 'Ben Carter',
      email: 'ben.carter@example.org',
      status: 'invited',
      roles: [],
      invitable: true,
      invite: { text: 'Invited 3 days ago', exact: 'Sent 18 Dec 2026, 09:05 UTC', problem: false },
      ...NO_FACTS,
    },
  ],
  next: null,
  recovered: false,
};
const show = (teamsOnly: boolean) =>
  renderInTheme(
    <PeopleScreen title="Your people" view={VIEW} invite={null} teamsOnly={teamsOnly} />,
  );

afterEach(cleanup);

describe('the people list of a person who manages only teams', () => {
  it('says whose people these are', () => {
    show(true);
    expect(screen.getByText('The people in the teams you manage.')).toBeTruthy();
    expect(screen.queryByText('Everyone in your organisation.')).toBeNull();
  });

  it('lists the people, each a link to their page', () => {
    show(true);
    const table = within(screen.getByRole('table', { name: 'People' }));
    expect(table.getByRole('link', { name: 'Asha Rao' })).toBeTruthy();
  });

  it('offers no way to groups, which are closed to them', () => {
    show(true);
    expect(screen.queryByRole('tab', { name: 'Groups' })).toBeNull();
  });

  it('offers no way to add a person', () => {
    show(true);
    expect(screen.queryByRole('button', { name: /add/i })).toBeNull();
  });

  it('offers no way to invite, to send an invite again or to cancel one', () => {
    show(true);
    expect(screen.queryByRole('button', { name: 'Invite people' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Invite actions for/ })).toBeNull();
    expect(screen.getAllByText('Invited 3 days ago').length).toBeGreaterThan(0);
  });

  it('still says "everyone" to a person who sees everyone', () => {
    show(false);
    expect(screen.getByText('Everyone in your organisation.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Groups' })).toBeTruthy();
  });
});
