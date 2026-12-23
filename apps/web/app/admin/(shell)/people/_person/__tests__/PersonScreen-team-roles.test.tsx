import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { aPerson } from '../../../../../../test/people';
import { renderInTheme } from '../../../../../../test/render';
import { PersonScreen } from '../PersonScreen';
import type { TeamRolesView } from '../team-roles';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('../../_actions/actions', () => ({ changePersonAction: vi.fn() }));

const ADMIN = personWith('admin');
const MANAGER = personWith('manager');
const HELD: TeamRolesView = {
  kind: 'held',
  items: [
    {
      orgUnitId: 'aaaaaaaa-0000-4000-8000-000000000001',
      unitName: 'Sales',
      role: 'manager',
      sources: ['manual'],
    },
  ],
  more: false,
};
const show = (viewer: typeof ADMIN, teamRoles: TeamRolesView | null) =>
  renderInTheme(
    <PersonScreen
      view={{ kind: 'person', person: aPerson() }}
      viewer={{ id: viewer.id, permissions: viewer.permissions }}
      added={false}
      teamRoles={teamRoles}
    />,
  );
const roles = () => within(screen.getByRole('region', { name: 'Roles' }));

afterEach(cleanup);

describe('a person\u2019s page, for the roles they hold over teams', () => {
  it('lists them with the other roles, for a viewer who manages roles', () => {
    show(ADMIN, HELD);
    expect(
      within(roles().getByRole('list', { name: 'Manager over' })).getByText('Sales'),
    ).toBeTruthy();
  });

  it('keeps the switches for the roles across the organisation', () => {
    show(ADMIN, HELD);
    expect(roles().getByRole('switch', { name: /^Manager/ })).toBeTruthy();
  });

  it('shows nothing of them to a viewer the page was given none for', () => {
    show(MANAGER, null);
    expect(roles().queryByText('Over teams')).toBeNull();
    expect(roles().queryByRole('link', { name: 'Change on Roles' })).toBeNull();
  });
});
