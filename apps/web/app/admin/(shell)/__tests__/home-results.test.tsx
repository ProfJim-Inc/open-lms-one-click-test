import { act, cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../test/me';
import { resetRequest } from '../../../../test/next-headers';
import { resetNavigation } from '../../../../test/next-navigation';
import { renderInTheme } from '../../../../test/render';
import { fetchReportCourses } from '../../../_api/courses';
import { loadMe, type Me } from '../../../_api/me';
import AdminShellLayout from '../layout';
import Home from '../page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../../test/next-headers')).headersMock);
vi.mock('../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../_api/courses', async () => ({
  ...(await vi.importActual<Record<string, unknown>>('../../../_api/courses')),
  fetchReportCourses: vi.fn(),
}));

const RESULTS = 'How learning is going';
const TEAM_MANAGER: Me = {
  ...personWith(),
  unitRoles: [
    {
      orgUnitId: 'aaaaaaaa-0000-4000-8000-000000000005',
      role: 'manager',
      permissions: ['people.read', 'progress.read'],
    },
  ],
};

async function open(me: Me): Promise<void> {
  vi.mocked(loadMe).mockResolvedValue({ kind: 'ok', me });
  const page = await Home();
  await act(async () => {
    renderInTheme(await AdminShellLayout({ children: page }));
  });
}
const analytics = () =>
  within(screen.getByRole('navigation', { name: 'Admin' })).queryByRole('link', {
    name: 'Analytics',
  });

beforeEach(() => {
  resetNavigation();
  resetRequest();
  vi.mocked(fetchReportCourses)
    .mockReset()
    .mockResolvedValue({ ok: false, kind: 'unavailable', reason: 'network' });
});
afterEach(cleanup);

describe('how learning is going, on Home', () => {
  it('is there for a manager of the whole organisation', async () => {
    await open(personWith('manager'));
    expect(analytics()).toBeTruthy();
    expect(screen.getByRole('region', { name: RESULTS })).toBeTruthy();
  });

  it('is left out for a manager of one team, whose courses the API does not list', async () => {
    await open(TEAM_MANAGER);
    expect(analytics()).toBeTruthy();
    expect(screen.queryByRole('region', { name: RESULTS })).toBeNull();
    expect(screen.queryByText('No courses yet')).toBeNull();
    expect(fetchReportCourses).not.toHaveBeenCalled();
  });
});
