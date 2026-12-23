import type { OrgUnit, Role, UnitRoleHolder } from '@open-lms/contracts';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { aPerson, held } from '../../../../../../test/people';
import { renderInTheme } from '../../../../../../test/render';
import type { Viewer } from '../../../people/_person/rules';
import { findPeopleAction } from '../../../people/_pick/actions';
import { changeUnitRoleAction, findUnitsAction } from '../../_actions/actions';
import { unitManagersHref, type RolesState } from '../../_state/address';
import type { UnitView } from '../../_state/load-unit';
import { UnitManagers } from '../UnitManagers';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../../people/_pick/actions', () => ({ findPeopleAction: vi.fn() }));
vi.mock('../../_actions/actions', () => ({
  findUnitsAction: vi.fn(),
  changeUnitRoleAction: vi.fn(),
}));

const UNIT_ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a03';
const SALES: OrgUnit = {
  id: UNIT_ID,
  parentId: null,
  kind: 'team',
  name: 'Sales',
  source: 'manual',
  path: [],
  childCount: 0,
  memberCount: 2,
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedAt: '2026-12-01T09:00:00.000Z',
};
const holder = (id: string, name: string, ...sources: string[]): UnitRoleHolder => ({
  id,
  displayName: name,
  email: `${name.split(' ')[0]?.toLowerCase()}@example.org`,
  status: 'active',
  roles: sources.map((source) => ({
    role: 'manager',
    source,
    givenAt: '2026-12-01T09:00:00.000Z',
  })),
});
const GRACE = holder('11111111-1111-4111-8111-111111111106', 'Grace Mbeki', 'manual');
const FARID = holder('11111111-1111-4111-8111-111111111103', 'Farid Haddad', 'scim');
const state = (unit: string | null): RolesState => ({ role: 'it_admin', after: null, unit });
const unitView = (...managers: UnitRoleHolder[]): UnitView => ({
  kind: 'unit',
  unit: SALES,
  managers,
  more: false,
});
const viewerWith = (...roles: Role[]): Viewer => {
  const me = personWith(...roles);
  return { id: me.id, permissions: me.permissions };
};
const IT_ADMIN = viewerWith('it_admin');
const ADMIN = viewerWith('admin');
const show = (view: UnitView | null, viewer: Viewer = IT_ADMIN) =>
  renderInTheme(<UnitManagers state={state(view ? UNIT_ID : null)} view={view} viewer={viewer} />);
/** Types part of a name in the person picker and picks the match. */
async function pick(name: RegExp, text: string): Promise<void> {
  await click(screen.getByRole('button', { name: /^Make someone a manager/ }));
  await userEvent.type(screen.getByRole('combobox', { name: 'Find a person' }), text);
  await click(await screen.findByRole('option', { name }));
}
const click = (element: HTMLElement) => userEvent.click(element);

beforeEach(() => {
  vi.mocked(changeUnitRoleAction).mockReset();
  vi.mocked(findPeopleAction).mockReset();
  vi.mocked(findUnitsAction).mockReset();
  Object.values(router).forEach((mock) => mock.mockReset());
});
afterEach(cleanup);

describe('managers over a unit', () => {
  it('asks for a unit first', () => {
    show(null);
    expect(screen.getByText('Choose a unit to see who manages it.')).toBeTruthy();
  });

  it('can be linked to, so a link from a unit lands on it', () => {
    show(unitView(GRACE));
    const section = screen.getByRole('region', { name: 'Managers over a unit' });
    expect(`#${section.id}`).toBe(new URL(unitManagersHref(UNIT_ID), 'http://web').hash);
  });

  it('puts the chosen unit in the address', async () => {
    vi.mocked(findUnitsAction).mockResolvedValue({
      kind: 'found',
      items: [{ id: UNIT_ID, name: 'Sales', kind: 'division', path: '' }],
      next: null,
    });
    show(null);
    await click(screen.getByRole('button', { name: /^Choose a unit/ }));
    await userEvent.type(screen.getByRole('combobox', { name: 'Choose a unit' }), 'sal');
    await click(await screen.findByRole('option', { name: /Sales/ }));
    expect(router.push).toHaveBeenCalledWith(`/admin/roles?unit=${UNIT_ID}`, { scroll: false });
  });

  it('lists the managers, with Remove only for a role given by hand', () => {
    show(unitView(GRACE, FARID));
    const list = within(screen.getByRole('list', { name: 'Managers of Sales' }));
    expect(
      list.getByRole('button', { name: 'Remove Grace Mbeki as a manager of Sales' }),
    ).toBeTruthy();
    expect(list.queryByRole('button', { name: /Farid Haddad/ })).toBeNull();
    expect(list.getByText(/cannot be removed here/)).toBeTruthy();
  });

  it('says when no one manages the unit, and when it is gone', () => {
    const { unmount } = show(unitView());
    expect(screen.getByText('No one manages this unit yet.')).toBeTruthy();
    unmount();
    show({ kind: 'missing' });
    expect(screen.getByText(/This unit no longer exists/)).toBeTruthy();
    expect(screen.queryByText(UNIT_ID)).toBeNull();
  });

  it('removes a manager and says so once the row is gone', async () => {
    vi.mocked(changeUnitRoleAction).mockResolvedValue({ kind: 'removed', still: [] });
    const { rerender } = show(unitView(GRACE));
    await click(screen.getByRole('button', { name: /^Remove Grace Mbeki/ }));
    expect(changeUnitRoleAction).toHaveBeenCalledWith(UNIT_ID, GRACE.id, 'remove');
    expect(router.refresh).toHaveBeenCalled();
    rerender(<UnitManagers state={state(UNIT_ID)} view={unitView()} viewer={IT_ADMIN} />);
    expect((await screen.findByRole('status')).textContent).toBe(
      'Grace Mbeki is no longer a manager of this unit.',
    );
  });

  it('asks before making someone a manager, then sends it', async () => {
    const person = aPerson({ displayName: 'Tomas Berg', email: 'tomas.berg@example.org' });
    vi.mocked(findPeopleAction).mockResolvedValue({ kind: 'found', items: [person], next: null });
    vi.mocked(changeUnitRoleAction).mockResolvedValue({ kind: 'given' });
    show(unitView());
    await click(screen.getByRole('button', { name: /^Make someone a manager/ }));
    await userEvent.type(screen.getByRole('combobox', { name: 'Find a person' }), 'tom');
    await click(await screen.findByRole('option', { name: /Tomas Berg/ }));
    const dialog = within(screen.getByRole('alertdialog'));
    expect(dialog.getByText('Make Tomas Berg a manager of Sales?')).toBeTruthy();
    await click(dialog.getByRole('button', { name: 'Make manager' }));
    expect(changeUnitRoleAction).toHaveBeenCalledWith(UNIT_ID, person.id, 'give');
    expect((await screen.findByRole('status')).textContent).toBe(
      'Tomas Berg is now a manager of this unit.',
    );
  });

  it('does not offer a deactivated person', async () => {
    const person = aPerson({ displayName: 'Tomas Berg', status: 'deactivated' });
    vi.mocked(findPeopleAction).mockResolvedValue({ kind: 'found', items: [person], next: null });
    show(unitView());
    await click(screen.getByRole('button', { name: /^Make someone a manager/ }));
    await userEvent.type(screen.getByRole('combobox', { name: 'Find a person' }), 'tom');
    await click(await screen.findByRole('option', { name: /Tomas Berg/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/deactivated/);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('does not offer someone who already manages the unit by hand', async () => {
    const grace = aPerson({ id: GRACE.id, displayName: 'Grace Mbeki' });
    vi.mocked(findPeopleAction).mockResolvedValue({ kind: 'found', items: [grace], next: null });
    show(unitView(GRACE));

    await pick(/Grace Mbeki/, 'gra');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'This person already has this role.',
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(changeUnitRoleAction).not.toHaveBeenCalled();
  });

  it('reads the reason out with the field the person was picked in', async () => {
    const grace = aPerson({ id: GRACE.id, displayName: 'Grace Mbeki' });
    vi.mocked(findPeopleAction).mockResolvedValue({ kind: 'found', items: [grace], next: null });
    show(unitView(GRACE));

    await pick(/Grace Mbeki/, 'gra');
    await screen.findByRole('alert');

    const field = screen.queryByRole('button', {
      name: /^Make someone a manager/,
      description: (described) => described.includes('This person already has this role.'),
    });
    expect(field).not.toBeNull();
  });

  it('offers someone who manages the unit only through a sync', async () => {
    const farid = aPerson({ id: FARID.id, displayName: 'Farid Haddad' });
    vi.mocked(findPeopleAction).mockResolvedValue({ kind: 'found', items: [farid], next: null });
    show(unitView(FARID));

    await pick(/Farid Haddad/, 'far');

    expect(
      within(screen.getByRole('alertdialog')).getByText('Make Farid Haddad a manager of Sales?'),
    ).toBeTruthy();
  });

  it('does not offer an admin a person who may do more than them', async () => {
    const above = aPerson({ displayName: 'Tomas Berg', roles: [held('it_admin')] });
    vi.mocked(findPeopleAction).mockResolvedValue({ kind: 'found', items: [above], next: null });
    show(unitView(), ADMIN);

    await pick(/Tomas Berg/, 'tom');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'This person can do more than you, so you cannot change their roles.',
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('offers an IT admin another IT admin', async () => {
    const peer = aPerson({ displayName: 'Tomas Berg', roles: [held('it_admin')] });
    vi.mocked(findPeopleAction).mockResolvedValue({ kind: 'found', items: [peer], next: null });
    show(unitView());

    await pick(/Tomas Berg/, 'tom');

    expect(screen.getByRole('alertdialog')).toBeTruthy();
  });

  it('says why when the API will not let an admin remove such a manager', async () => {
    vi.mocked(changeUnitRoleAction).mockResolvedValue({ kind: 'above_you' });
    show(unitView(GRACE), ADMIN);

    await click(screen.getByRole('button', { name: /^Remove Grace Mbeki/ }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'This person can do more than you, so you cannot change their roles.',
    );
  });

  it('shows a refusal plainly', async () => {
    vi.mocked(changeUnitRoleAction).mockResolvedValue({ kind: 'by_source' });
    show(unitView(GRACE));
    await click(screen.getByRole('button', { name: /^Remove Grace Mbeki/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/cannot be removed here/);
  });
});
