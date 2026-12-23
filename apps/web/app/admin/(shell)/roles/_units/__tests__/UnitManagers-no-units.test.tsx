import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import type { RolesState } from '../../_state/address';
import { UnitManagers } from '../UnitManagers';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../../../people/_pick/actions', () => ({ findPeopleAction: vi.fn() }));
vi.mock('../../_actions/actions', () => ({
  findUnitsAction: vi.fn(),
  changeUnitRoleAction: vi.fn(),
}));

const STATE: RolesState = { role: 'it_admin', after: null, unit: null };
const VIEWER = { id: 'viewer', permissions: ['roles.manage'] } as const;

afterEach(cleanup);

describe('managers over a unit, before any unit exists', () => {
  it('says there are no teams yet and links to Teams', () => {
    renderInTheme(<UnitManagers state={STATE} view={null} viewer={VIEWER} noUnits />);
    expect(screen.getByText(/There are no teams or divisions yet\./)).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Go to Teams' });
    expect(link.getAttribute('href')).toBe('/admin/organisation');
  });

  it('offers no picker with nothing to pick', () => {
    renderInTheme(<UnitManagers state={STATE} view={null} viewer={VIEWER} noUnits />);
    expect(screen.queryByRole('button', { name: /^Choose a unit/ })).toBeNull();
    expect(screen.queryByText('Choose a unit to see who manages it.')).toBeNull();
  });

  it('keeps the picker when there are units', () => {
    renderInTheme(<UnitManagers state={STATE} view={null} viewer={VIEWER} />);
    expect(screen.getByRole('button', { name: /^Choose a unit/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Go to Teams' })).toBeNull();
  });
});
