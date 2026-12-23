import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../../test/render';
import { aToken } from '../../../../../../../test/sign-in';
import type { ScimToken } from '@open-lms/contracts';
import type { SyncView } from '../../_state/load';
import { SyncCard } from '../SyncCard';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../_actions/actions', () => ({
  createTokenAction: vi.fn(),
  revokeTokenAction: vi.fn(),
}));

const ADDRESS = 'https://lms.example.org/scim/v2';
const listOf = (...items: ScimToken[]): SyncView['tokens'] => ({ kind: 'list', items });
const show = (tokens: SyncView['tokens'], address: string | null = ADDRESS) =>
  renderInTheme(<SyncCard view={{ address, tokens }} />);
const rows = () =>
  within(screen.getByRole('list', { name: 'Sync tokens' })).getAllByRole('listitem');
const USED = aToken({
  id: '7b2a1d63-9a1f-4e6f-8b68-3a2a9a1d1b03',
  label: 'Okta',
  lastUsedAt: '2026-12-20T08:15:00.000Z',
});
const REVOKED = aToken({
  id: '7b2a1d63-9a1f-4e6f-8b68-3a2a9a1d1b04',
  label: null,
  revokedAt: '2026-12-10T10:00:00.000Z',
});

beforeEach(() => Object.values(router).forEach((mock) => mock.mockReset()));
afterEach(cleanup);

describe('the account sync card: the address', () => {
  it('is a section named for what it holds', () => {
    show(listOf());
    expect(screen.getByRole('region', { name: 'Account sync (SCIM)' })).toBeTruthy();
  });

  it('shows the address to give a directory, and copies it', async () => {
    const user = userEvent.setup();
    show(listOf());
    expect(screen.getByText(ADDRESS)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Copy address' }));
    expect(await navigator.clipboard.readText()).toBe(ADDRESS);
    expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy();
  });

  it('says how the address is made up when this install does not know it', () => {
    show(listOf(), null);
    expect(screen.getByText(/followed by \/scim\/v2/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy address' })).toBeNull();
  });
});

describe('the account sync card: the tokens', () => {
  it('lists each token with when it was made and last used', () => {
    const { container } = show(listOf(USED, aToken()));
    const [used, unused] = rows();
    expect(used?.textContent).toMatch(/^Okta.*Active.*Created.*Last used/);
    expect(unused?.textContent).toMatch(/^Directory sync.*Active.*Created.*Never used/);
    expect(container.querySelector(`time[datetime="${USED.lastUsedAt}"]`)).not.toBeNull();
    expect(container.querySelectorAll(`time[datetime="${USED.createdAt}"]`)).toHaveLength(2);
  });

  it('offers to revoke a token that works, named for it', () => {
    show(listOf(USED));
    expect(screen.getByRole('button', { name: 'Revoke the token Okta' })).toBeTruthy();
  });

  it('shows a revoked token as revoked, with nothing left to do to it', () => {
    show(listOf(REVOKED));
    expect(rows()[0]?.textContent).toMatch(/^No name.*Revoked.*Created.*Revoked/);
    expect(screen.queryByRole('button', { name: /^Revoke/ })).toBeNull();
  });

  it('says there are no tokens yet, and what one is for', () => {
    show(listOf());
    expect(screen.getByText('No tokens yet')).toBeTruthy();
    expect(screen.getByText(/Create one for your directory/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create token' })).toBeTruthy();
  });

  it('says why the tokens could not be read, and still shows the address', () => {
    show({ kind: 'problem', problem: { kind: 'error', requestId: 'req-9' } });
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.getByText('req-9')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.getByText(ADDRESS)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Create token' })).toBeNull();
  });
});
