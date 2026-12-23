import type { Role } from '@open-lms/contracts';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith, signedInAs } from '../../../../../test/me';
import { resetRequest } from '../../../../../test/next-headers';
import { navigation, resetNavigation } from '../../../../../test/next-navigation';
import { renderInTheme } from '../../../../../test/render';
import { loadMe, type MeResult } from '../../../../_api/me';
import { shellData } from '../../../_guard/shell-data';
import { ADMIN_TITLE } from '../../../_ui/brand';
import SettingsPage, { generateMetadata } from '../page';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../test/next-navigation')).navigationMock,
);
vi.mock('next/headers', async () => (await import('../../../../../test/next-headers')).headersMock);
vi.mock('../../../../_api/me', () => ({ loadMe: vi.fn() }));

const answer = (result: MeResult) => vi.mocked(loadMe).mockResolvedValue(result);
const headings = () => screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent);
const railSettingsPath = (...roles: Role[]): string | undefined =>
  shellData(personWith(...roles), { initialLayout: 'rail', signOutPath: null })
    .groups.flatMap((group) => group.entries)
    .find((entry) => entry.key === 'settings')?.path;

beforeEach(() => {
  resetNavigation();
  resetRequest();
  vi.mocked(loadMe).mockReset();
});
afterEach(cleanup);

describe('the Settings address, typed directly', () => {
  it.each<[string, Role[]]>([
    ['an IT admin', ['it_admin']],
    ['an admin', ['admin']],
  ])('takes %s where the Settings item of the rail goes', async (_who, roles) => {
    answer(signedInAs(...roles));

    await expect(SettingsPage()).rejects.toThrow(/^NEXT_REDIRECT/);

    expect(navigation.redirect).toHaveBeenCalledWith(railSettingsPath(...roles));
    expect(navigation.redirect).toHaveBeenCalledWith('/admin/settings/connectors');
  });

  it.each<[string, Role[]]>([
    ['a manager', ['manager']],
    ['a creator', ['author']],
  ])('tells %s that Settings is not part of their account', async (_who, roles) => {
    answer(signedInAs(...roles));

    renderInTheme(await SettingsPage());

    expect(headings()).toEqual(['You do not have access to this page']);
    expect(screen.getByText('Settings is not part of your account')).toBeTruthy();
    expect(navigation.redirect).not.toHaveBeenCalled();
    expect(await generateMetadata()).toEqual({ title: `No access · ${ADMIN_TITLE}` });
  });

  it('shows a learner the no-access state, and leads nowhere', async () => {
    answer(signedInAs());

    renderInTheme(await SettingsPage());

    expect(headings()).toEqual(['You do not have admin access']);
    expect(navigation.redirect).not.toHaveBeenCalled();
  });

  it('draws nothing of Settings for a signed-out person', async () => {
    answer({ kind: 'signed_out' });

    renderInTheme(await SettingsPage());

    expect(screen.queryByText(/Settings/)).toBeNull();
    expect(navigation.redirect).not.toHaveBeenCalled();
  });
});
