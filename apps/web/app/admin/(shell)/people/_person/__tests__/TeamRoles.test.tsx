import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderInTheme } from '../../../../../../test/render';
import { TeamRoles } from '../TeamRoles';
import type { TeamRolesView } from '../team-roles';

const over = (unitName: string, role = 'manager', n = 1) => ({
  orgUnitId: `aaaaaaaa-0000-4000-8000-00000000000${n}`,
  unitName,
  role,
  sources: ['manual'],
});
const held = (items: ReturnType<typeof over>[], more = false): TeamRolesView => ({
  kind: 'held',
  items,
  more,
});
const show = (view: TeamRolesView) => renderInTheme(<TeamRoles view={view} />);
const names = (label: string) =>
  within(screen.getByRole('list', { name: label }))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

afterEach(cleanup);

describe('the roles a person holds over teams', () => {
  it('names each team the person manages', () => {
    show(held([over('Sales', 'manager', 1), over('Support', 'manager', 2)]));
    expect(names('Manager over')).toEqual(['Sales', 'Support']);
  });

  it('keeps a role this build does not know apart, under its own name', () => {
    show(held([over('Sales', 'manager', 1), over('Support', 'coach', 2)]));
    expect(names('Manager over')).toEqual(['Sales']);
    expect(names('coach over')).toEqual(['Support']);
  });

  it('says so when the person holds none', () => {
    show(held([]));
    expect(screen.getByText('No roles over a team.')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('says there are more than it shows', () => {
    show(held([over('Sales')], true));
    expect(screen.getByText('There are more. The Roles page lists them all.')).toBeTruthy();
  });

  it('says when they could not be loaded, without hiding the rest of the page', () => {
    show({ kind: 'problem' });
    expect(
      screen.getByText('The roles over teams could not be loaded. Reload to try again.'),
    ).toBeTruthy();
  });

  it.each<TeamRolesView>([held([over('Sales')]), held([]), { kind: 'problem' }])(
    'links to the Roles page, where they are changed',
    (view) => {
      show(view);
      expect(screen.getByRole('link', { name: 'Change on Roles' }).getAttribute('href')).toBe(
        '/admin/roles',
      );
    },
  );

  it('is read only: it has no switch and no button', () => {
    show(held([over('Sales')]));
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
