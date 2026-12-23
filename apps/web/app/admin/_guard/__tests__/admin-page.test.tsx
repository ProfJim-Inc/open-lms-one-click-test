import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signedInAs } from '../../../../test/me';
import { resetRequest } from '../../../../test/next-headers';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { loadMe, type MeResult } from '../../../_api/me';
import HomePage from '../../(shell)/page';
import { AdminShell } from '../../_ui/AdminShell';
import { adminNotFoundPage, adminPage, adminTitle, type AdminPageContext } from '../admin-page';
import { shellData } from '../shell-data';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../../test/next-headers')).headersMock);
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));

const SECRET = 'the page body';
const answer = (result: MeResult) => vi.mocked(loadMe).mockResolvedValue(result);
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

async function open(key: string, render = vi.fn((_: AdminPageContext) => <h1>{SECRET}</h1>)) {
  renderInTheme(await adminPage(key, render)());
  return render;
}

beforeEach(() => {
  resetNavigation();
  resetRequest();
  vi.mocked(loadMe).mockReset();
});
afterEach(cleanup);

describe('a page the person may open', () => {
  it('is drawn', async () => {
    answer(signedInAs('manager'));
    await open('people');
    expect(heading()).toBe(SECRET);
  });

  it('asks the API who is signed in before drawing', async () => {
    answer(signedInAs('manager'));
    await open('people');
    expect(loadMe).toHaveBeenCalledTimes(1);
  });

  it('is handed the person, their name and its own menu entry', async () => {
    answer(signedInAs('manager'));
    const render = await open('people');
    const context = render.mock.calls[0]?.[0];
    expect([context?.me.email, context?.name, context?.entry.path]).toEqual([
      'someone@example.org',
      'Someone Example',
      '/admin/people',
    ]);
  });
});

describe("Home, when the person's roles changed since the shell was drawn", () => {
  it("offers what the shell's menu shows, so the two never disagree", async () => {
    const drawnFor = signedInAs('author');
    if (drawnFor.kind !== 'ok') {
      throw new Error('expected a signed-in person');
    }
    const shown = shellData(drawnFor.me, { initialLayout: 'rail', signOutPath: null });
    answer(signedInAs('manager'));
    navigation.pathname = '/admin';
    renderInTheme(<AdminShell data={shown}>{await HomePage()}</AdminShell>);
    expect(screen.getByRole('region', { name: 'Your courses' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Recent activity' })).toBeNull();
  });
});

describe('what Next.js hands a page', () => {
  const PROPS = { searchParams: Promise.resolve({ q: 'rao' }) };
  const render = () => vi.fn((_: AdminPageContext, __?: typeof PROPS) => <h1>{SECRET}</h1>);

  it('goes on to the page untouched', async () => {
    answer(signedInAs('manager'));
    const page = render();
    await adminPage('people', page)(PROPS);
    expect(page.mock.calls[0]?.[1]).toBe(PROPS);
  });

  it('is not needed: a page that takes nothing is still drawn', async () => {
    answer(signedInAs('manager'));
    const page = render();
    await adminPage('people', page)();
    expect(page.mock.calls[0]?.[1]).toBeUndefined();
  });

  it('never reaches a page the person may not open', async () => {
    answer(signedInAs('manager'));
    const page = render();
    await adminPage('roles', page)(PROPS);
    expect(page).not.toHaveBeenCalled();
  });
});

describe('a direct visit to a page without its permission', () => {
  it('draws the no-access page, not the page', async () => {
    answer(signedInAs('manager'));
    const render = await open('roles');
    expect(heading()).toBe('You do not have access to this page');
    expect(render).not.toHaveBeenCalled();
  });
});

describe('a page is never drawn', () => {
  it.each<[string, MeResult, string]>([
    ['when signed out', { kind: 'signed_out' }, 'You are signed out'],
    ['when not registered', { kind: 'not_registered' }, 'You are not on the list yet'],
    [
      'before the email is confirmed',
      { kind: 'email_not_verified' },
      'Confirm your email address first',
    ],
    ['when the account is turned off', { kind: 'deactivated' }, 'Your account is turned off'],
    ['when the API refuses', { kind: 'forbidden' }, 'You do not have admin access'],
    ['for a person with no admin permission', signedInAs(), 'You do not have admin access'],
    [
      'when the sign-in server is down',
      { kind: 'unavailable', reason: 'auth' },
      'The sign-in server is not answering',
    ],
    [
      'when the API cannot be reached',
      { kind: 'unavailable', reason: 'network' },
      'We could not reach the server',
    ],
    ['after an unexpected answer', { kind: 'error', requestId: 'req-9' }, 'Something went wrong'],
  ])('%s', async (_name, result, title) => {
    answer(result);
    const render = await open('people');
    expect(heading()).toBe(title);
    expect(render).not.toHaveBeenCalled();
  });

  it('shows the request id of an unexpected answer', async () => {
    answer({ kind: 'error', requestId: 'req-9' });
    await open('people');
    expect(screen.getByText('req-9')).toBeTruthy();
  });
});

describe('an address nothing lives at', () => {
  it('says "not found" to a person with admin access', async () => {
    answer(signedInAs('manager'));
    renderInTheme(await adminNotFoundPage()());
    expect(heading()).toBe('This page does not exist');
  });

  it.each<[string, MeResult, string]>([
    ['a signed-out person', { kind: 'signed_out' }, 'You are signed out'],
    ['a person with no admin permission', signedInAs(), 'You do not have admin access'],
  ])('does not tell %s whether the page exists', async (_name, result, title) => {
    answer(result);
    renderInTheme(await adminNotFoundPage()());
    expect(heading()).toBe(title);
    expect(screen.queryByText('Nothing lives at this address')).toBeNull();
  });
});

describe('declaring a page', () => {
  it('fails at once for a key the menu does not have', () => {
    expect(() => adminPage('nope', () => null)).toThrow('No admin menu entry has the key "nope".');
  });

  it('fails at once for a title key the menu does not have', () => {
    expect(() => adminTitle('nope')).toThrow('No admin menu entry has the key "nope".');
  });
});

describe('the browser-tab title', () => {
  const SUFFIX = ' · Open LMS admin';
  const title = async (key: string | null) => {
    const full = (await adminTitle(key)()).title;
    expect(full.endsWith(SUFFIX)).toBe(true);
    return full.slice(0, -SUFFIX.length);
  };

  it('is the page name for a person who may open the page', async () => {
    answer(signedInAs('it_admin'));
    expect(await title('audit')).toBe('Audit log');
  });

  it('does not name a page the person may not open', async () => {
    answer(signedInAs('manager'));
    expect(await title('audit')).toBe('No access');
  });

  it.each<[string, MeResult, string]>([
    ['a signed-out person', { kind: 'signed_out' }, 'You are signed out'],
    ['a person with no admin permission', signedInAs(), 'You do not have admin access'],
    [
      'anyone after an unexpected answer',
      { kind: 'error', requestId: null },
      'Something went wrong',
    ],
  ])('says why the area is closed to %s, not the page name', async (_name, result, expected) => {
    answer(result);
    expect(await title('audit')).toBe(expected);
  });

  it('says "not found" for an unknown address, to a person with admin access', async () => {
    answer(signedInAs('manager'));
    expect(await title(null)).toBe('Page not found');
  });

  it('does not tell a signed-out person that an address is unknown', async () => {
    answer({ kind: 'signed_out' });
    expect(await title(null)).toBe('You are signed out');
  });
});
