import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { personWith, signedInAs } from '../../../../test/me';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { loadMe, type MeResult } from '../../../_api/me';
import { fetchSetup } from '../../../_api/setup';
import Setup, { generateMetadata } from '../page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../_api/setup', () => ({ fetchSetup: vi.fn() }));
vi.mock('../actions', () => ({ saveSetup: vi.fn() }));

beforeEach(() => {
  resetNavigation('/admin/setup');
  vi.resetAllMocks();
  vi.mocked(loadMe).mockResolvedValue(signedInAs('it_admin'));
});
afterEach(cleanup);

it.each<[MeResult, string]>([
  [signedInAs(), 'You do not have admin access'],
  [signedInAs('admin'), 'You do not have access to this page'],
  [{ kind: 'deactivated' }, 'Your account is turned off'],
  [{ kind: 'unavailable', reason: 'auth' }, 'The sign-in server is not answering'],
  [{ kind: 'error', requestId: 'req-1' }, 'Something went wrong'],
])('uses the usual admin state and skips setup for %j', async (me, heading) => {
  vi.mocked(loadMe).mockResolvedValue(me);
  renderInTheme(await Setup());
  expect(screen.getByRole('heading', { level: 1, name: heading })).toBeTruthy();
  const title = heading.includes('this page') ? 'No access' : heading;
  expect(await generateMetadata()).toEqual({ title: `${title} · Open LMS admin` });
  expect(fetchSetup).not.toHaveBeenCalled();
});

it('is the sign-in page for a signed-out person, and comes back to setup', async () => {
  vi.mocked(loadMe).mockResolvedValue({ kind: 'signed_out' });
  const { container } = renderInTheme(await Setup());
  expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
  const returnTo = container.querySelector<HTMLInputElement>('input[name="returnTo"]');
  expect(returnTo?.value).toBe('/admin/setup');
  expect(fetchSetup).not.toHaveBeenCalled();
});

it('reads setup before rendering for a person with just platform.manage', async () => {
  vi.mocked(loadMe).mockResolvedValue({
    kind: 'ok',
    me: { ...personWith(), permissions: ['platform.manage'] },
  });
  vi.mocked(fetchSetup).mockResolvedValue({
    ok: true,
    data: {
      name: 'School',
      choices: { signIn: 'google', people: 'csv', content: 'upload' },
      version: 4,
      completedAt: '2026-12-22T10:00:00Z',
    },
  });
  const page = await Setup();
  expect(fetchSetup).toHaveBeenCalledOnce();
  renderInTheme(page);
  expect(screen.getByRole('radio', { name: 'Google', checked: true })).toBeTruthy();
});

it('offers a retry and the safe reference if saved answers could not be read', async () => {
  vi.mocked(fetchSetup).mockResolvedValue({ ok: false, kind: 'unreadable', requestId: 'req-52' });
  renderInTheme(await Setup());
  expect(screen.getByText('req-52')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.queryByRole('radiogroup')).toBeNull();
});

it('shows the signed-out screen if the session ends between the checks', async () => {
  vi.mocked(fetchSetup).mockResolvedValue({ ok: false, kind: 'signed_out' });
  renderInTheme(await Setup());
  expect(
    screen.getByRole('heading', { name: 'Run interactive learning that sticks' }),
  ).toBeTruthy();
});

it('focuses Ready when the server revalidates setup with a new version after saving', async () => {
  const before = { name: 'School', choices: null, version: 0, completedAt: null };
  const after = {
    name: 'School',
    choices: { signIn: 'company', people: 'sync', content: 'bring' },
    version: 1,
    completedAt: '2026-12-22T10:00:00Z',
  } as const;
  vi.mocked(fetchSetup)
    .mockResolvedValueOnce({ ok: true, data: before })
    .mockResolvedValueOnce({ ok: true, data: after });
  navigation.search = '?step=content';
  const { rerender } = renderInTheme(await Setup());
  navigation.search = '?step=ready';
  rerender(await Setup());
  expect(screen.getByRole('heading', { name: 'Setup saved for School' })).toBe(
    document.activeElement,
  );
});
