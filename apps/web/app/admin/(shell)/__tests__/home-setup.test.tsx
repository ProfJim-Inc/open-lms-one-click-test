import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../test/me';
import { resetRequest } from '../../../../test/next-headers';
import { resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { callAdminApi } from '../../../_api/admin-call';
import { loadMe, type Me } from '../../../_api/me';
import Home from '../page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../../test/next-headers')).headersMock);
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../_api/admin-call', () => ({ callAdminApi: vi.fn() }));

const ask = vi.mocked(callAdminApi);
const unfinished = { name: 'School', version: 0, completedAt: null, choices: null };
const link = () => screen.queryByRole('link', { name: 'Open setup' });

async function open(me: Me = { ...personWith(), permissions: ['platform.manage'] }) {
  vi.mocked(loadMe).mockResolvedValue({ kind: 'ok', me });
  await act(async () => {
    renderInTheme(await Home());
  });
  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Someone');
}

beforeEach(() => {
  resetNavigation();
  resetRequest();
  ask.mockReset().mockResolvedValue({ ok: true, data: unfinished });
});
afterEach(cleanup);

describe('organisation setup on Home', () => {
  it('links to unfinished setup for someone with platform.manage', async () => {
    await open();
    expect(link()?.getAttribute('href')).toBe('/admin/setup');
    expect(ask.mock.calls[0]?.[0].path).toBe('/admin/setup');
  });

  it('does not ask for setup or offer it without the permission, even with an IT admin role', async () => {
    await open({ ...personWith('it_admin'), permissions: ['people.read'] });
    expect(ask).not.toHaveBeenCalled();
    expect(link()).toBeNull();
  });

  it('hides setup once completed, including an upgraded organisation with no choices', async () => {
    ask.mockResolvedValue({
      ok: true,
      data: { ...unfinished, completedAt: '2026-12-22T12:00:00Z' },
    });
    await open();
    expect(link()).toBeNull();
  });

  it('keeps Home available without a notice when the setup API is unavailable', async () => {
    ask.mockResolvedValue({ ok: false, kind: 'unavailable', reason: 'network' });
    await open();
    expect(link()).toBeNull();
  });

  it('shows the rest of Home while setup is still loading', async () => {
    ask.mockReturnValue(new Promise(() => undefined));
    await open();
    expect(link()).toBeNull();
  });

  it('keeps Home available without a notice if the read throws', async () => {
    ask.mockRejectedValue(new Error('Read failed'));
    await open();
    expect(link()).toBeNull();
  });
});
