import type { AdminNeedsCode } from '@open-lms/contracts';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../test/me';
import { resetRequest } from '../../../../test/next-headers';
import { resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { loadMe } from '../../../_api/me';
import AdminShellLayout from '../layout';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../../test/next-headers')).headersMock);
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));

const managerHeldBack = (adminNeedsCode: AdminNeedsCode) =>
  vi.mocked(loadMe).mockResolvedValue({
    kind: 'ok',
    me: { ...personWith('manager'), adminNeedsCode },
  });
const layout = () => AdminShellLayout({ children: <h1>The page</h1> });
const enterCode = () => screen.queryByRole('button', { name: 'Enter code' });

beforeEach(() => {
  resetNavigation('/admin/people');
  resetRequest();
  vi.mocked(loadMe).mockReset();
});
afterEach(cleanup);

describe('the waiting notice in the shell, by how the person signed in', () => {
  it('gives a manager from a school sign-in no button, and says who checks the code', async () => {
    managerHeldBack('school');
    renderInTheme(await layout());
    expect(screen.getByText(/someone has to check your one-time code first/)).toBeTruthy();
    expect(enterCode()).toBeNull();
  });

  it('gives a manager from a local sign-in the button', async () => {
    managerHeldBack('local');
    renderInTheme(await layout());
    expect(enterCode()).toBeTruthy();
  });
});
