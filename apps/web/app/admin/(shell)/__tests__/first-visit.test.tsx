import { cleanup, screen } from '@testing-library/react';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proxy } from '../../../../proxy';
import { personWith } from '../../../../test/me';
import { request, resetRequest } from '../../../../test/next-headers';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { callAdminApi } from '../../../_api/admin-call';
import { loadMe, type Me } from '../../../_api/me';
import { rememberVisit, setupOpenedCookie } from '../../setup/first-visit';
import AdminShellLayout from '../layout';
import AdminHome from '../page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../../test/next-headers')).headersMock);
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../_api/admin-call', () => ({ callAdminApi: vi.fn() }));

const ask = vi.mocked(callAdminApi);
const unfinished = { name: 'School', version: 0, completedAt: null, choices: null };
const owner: Me = { ...personWith(), permissions: ['platform.manage'] };
const FORWARDED = 'x-middleware-request-';

/** Asks for the page as a browser does, up to the point where the server starts to draw. */
async function sendRequest(path: string, me: Me, sent: Record<string, string>) {
  vi.mocked(loadMe).mockResolvedValue({ kind: 'ok', me });
  const passed = await proxy(new NextRequest(`https://lms.example.org${path}`, { headers: sent }));
  for (const [name, value] of passed.headers) {
    if (name.startsWith(FORWARDED)) {
      request.headers[name.slice(FORWARDED.length)] = value;
    }
  }
}
async function open(path = '/admin', me: Me = owner, sent: Record<string, string> = {}) {
  await sendRequest(path, me, sent);
  renderInTheme(await AdminShellLayout({ children: <h1 data-testid="page">The page</h1> }));
}
const sentTo = () => navigation.redirect.mock.calls.flat();

beforeEach(() => {
  resetNavigation();
  resetRequest();
  ask.mockReset().mockResolvedValue({ ok: true, data: unfinished });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('opening unfinished setup by itself', () => {
  it('opens it instead of Home, before anything is drawn', async () => {
    await expect(open()).rejects.toThrow('NEXT_REDIRECT');
    expect(sentTo()).toEqual(['/admin/setup']);
    expect(screen.queryByTestId('page')).toBeNull();
  });

  it('opens it for someone who comes to Home from another page, where the layout stays', async () => {
    await sendRequest('/admin', owner, {});
    await expect(AdminHome({})).rejects.toThrow('NEXT_REDIRECT');
    expect(sentTo()).toEqual(['/admin/setup']);
  });

  it('opens it only once for each organisation', async () => {
    request.cookies[setupOpenedCookie(owner.organisationId)] = '1';
    await open();
    expect(screen.getByTestId('page')).toBeTruthy();
    expect(ask).not.toHaveBeenCalled();
    const other = { ...owner, organisationId: '00000000-0000-4000-8000-0000000000ff' };
    await expect(open('/admin', other)).rejects.toThrow('NEXT_REDIRECT');
  });

  it('leaves every other page alone, even when the browser sends the mark itself', async () => {
    await open('/admin/people', owner, { 'x-lms-admin-home': '1' });
    expect(sentTo()).toEqual([]);
    expect(ask).not.toHaveBeenCalled();
  });

  it('stays on Home when setup is finished, not allowed or could not be read', async () => {
    ask.mockResolvedValue({
      ok: true,
      data: { ...unfinished, completedAt: '2026-12-22T12:00:00Z' },
    });
    await open();
    ask.mockResolvedValue({ ok: false, kind: 'unavailable', reason: 'network' });
    await open();
    ask.mockRejectedValue(new Error('Read failed'));
    await open();
    ask.mockReset();
    await open('/admin', { ...personWith('it_admin'), permissions: ['people.read'] });
    expect(ask).not.toHaveBeenCalled();
    expect(sentTo()).toEqual([]);
  });

  it('shows Home when the answer takes too long', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    ask.mockReturnValue(new Promise(() => undefined));
    const opened = open();
    await vi.advanceTimersByTimeAsync(2000);
    await opened;
    expect(sentTo()).toEqual([]);
  });
});

it('remembers the visit in a cookie the server reads', () => {
  rememberVisit(owner.organisationId);
  expect(document.cookie).toContain(`${setupOpenedCookie(owner.organisationId)}=1`);
});
