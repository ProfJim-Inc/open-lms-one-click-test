import type { AdminNeedsCode } from '@open-lms/contracts';
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith, signedInAs } from '../../../../test/me';
import { resetRequest } from '../../../../test/next-headers';
import { navigation, resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { loadMe, type MeResult } from '../../../_api/me';
import AdminShellLayout from '../layout';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../../test/next-headers')).headersMock);
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));

const NOTICE = /You have admin sections waiting/;
const answer = (result: MeResult) => vi.mocked(loadMe).mockResolvedValue(result);
const heldBack = (
  adminNeedsCode: AdminNeedsCode,
  ...roles: Parameters<typeof personWith>
): MeResult => ({ kind: 'ok', me: { ...personWith(...roles), adminNeedsCode } });
const layout = () => AdminShellLayout({ children: <h1 data-testid="page">The page</h1> });

beforeEach(() => {
  resetNavigation('/admin/people');
  resetRequest();
  vi.mocked(loadMe).mockReset();
});
afterEach(cleanup);

describe('the shell, when admin roles are held back until a one-time code', () => {
  it('sends a person with nothing else to open through sign-in, once', async () => {
    answer(heldBack('local'));
    await expect(layout()).rejects.toThrow('NEXT_REDIRECT');
    expect(navigation.redirect.mock.calls).toEqual([
      ['/auth/sign-in?returnTo=%2Fadmin%2Ftwo-step'],
    ]);
  });

  it('tells a school account why instead, and sends it nowhere', async () => {
    answer(heldBack('school'));
    renderInTheme(await layout());
    expect(navigation.redirect).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Your role needs a one-time code',
    );
    expect(screen.queryByTestId('page')).toBeNull();
  });

  it.each<AdminNeedsCode>(['local', 'school'])(
    'tells a manager from a %s sign-in the same',
    async (signIn) => {
      answer(heldBack(signIn, 'manager'));
      renderInTheme(await layout());
      expect(screen.getByText(NOTICE)).toBeTruthy();
    },
  );

  it('lets a manager in and tells them admin sections are waiting', async () => {
    answer(heldBack('local', 'manager'));
    renderInTheme(await layout());
    const main = within(screen.getByRole('main'));
    expect(navigation.redirect).not.toHaveBeenCalled();
    expect(main.getByText(NOTICE)).toBeTruthy();
    expect(main.getByTestId('page')).toBeTruthy();
  });

  it('puts the notice above the page', async () => {
    answer(heldBack('local', 'manager'));
    renderInTheme(await layout());
    const notice = screen.getByText(NOTICE);
    const page = screen.getByTestId('page');
    expect(notice.compareDocumentPosition(page) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each<[string, MeResult]>([
    ['a manager whose roles are all there', signedInAs('manager')],
    ['an admin who entered the code', signedInAs('admin')],
  ])('shows no notice to %s', async (_who, result) => {
    answer(result);
    renderInTheme(await layout());
    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(navigation.redirect).not.toHaveBeenCalled();
  });

  it('sends nobody to sign-in who simply has no admin role', async () => {
    answer(signedInAs());
    renderInTheme(await layout());
    expect(navigation.redirect).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'You do not have admin access',
    );
  });
});
