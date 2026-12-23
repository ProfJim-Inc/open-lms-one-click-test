import type { Person, Role } from '@open-lms/contracts';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { aPerson, held, PERSON_ID } from '../../../../../../test/people';
import { renderInTheme } from '../../../../../../test/render';
import { BLOCK_COPY } from '../../../roles/_copy/screen';
import { changePersonAction } from '../../_actions/actions';
import { PersonScreen } from '../PersonScreen';
import type { Viewer } from '../rules';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('../../_actions/actions', () => ({ changePersonAction: vi.fn() }));

const action = vi.mocked(changePersonAction);
const viewerWith = (...roles: Role[]): Viewer => {
  const me = personWith(...roles);
  return { id: me.id, permissions: me.permissions };
};
const show = (person: Person, viewer: Viewer) =>
  renderInTheme(<PersonScreen view={{ kind: 'person', person }} viewer={viewer} added={false} />);
const roles = () => within(screen.getByRole('region', { name: 'Roles' }));
const roleSwitch = (name: string) =>
  roles().getByRole<HTMLButtonElement>('switch', { name: new RegExp(`^${name}`) });

/** The switch as a screen reader finds it: by its name and by what describes it. */
const describedSwitch = (name: string, saying: string) =>
  roles().queryByRole('switch', {
    name: new RegExp(`^${name}`),
    description: (described) => described.includes(saying),
  });

beforeEach(() => action.mockReset());
afterEach(cleanup);

describe('the switch of your own last role that manages roles', () => {
  const ADMIN = viewerWith('admin');
  const myself = (...mine: ReturnType<typeof held>[]) => aPerson({ id: ADMIN.id, roles: mine });

  it('is off before any click, with the reason the Roles page gives', () => {
    show(myself(held('admin'), held('author')), ADMIN);

    expect(roleSwitch('Admin').disabled).toBe(true);
    expect(roles().getByText(BLOCK_COPY.own_last_manager)).toBeTruthy();
  });

  it('reads the reason out with the switch, as part of what describes it', () => {
    show(myself(held('admin'), held('author')), ADMIN);

    expect(describedSwitch('Admin', BLOCK_COPY.own_last_manager)).not.toBeNull();
    expect(describedSwitch('Admin', 'Can do everything except')).not.toBeNull();
    expect(describedSwitch('Creator', BLOCK_COPY.own_last_manager)).toBeNull();
  });

  it('leaves your other roles to be switched', () => {
    show(myself(held('admin'), held('author')), ADMIN);

    expect(roleSwitch('Creator').disabled).toBe(false);
    expect(roleSwitch('Manager').disabled).toBe(false);
  });

  it('can be used while another of your roles still manages roles', () => {
    const both = viewerWith('it_admin', 'admin');
    show(aPerson({ id: both.id, roles: [held('it_admin'), held('admin')] }), both);

    expect(roleSwitch('Admin').disabled).toBe(false);
    expect(roles().queryByText(BLOCK_COPY.own_last_manager)).toBeNull();
  });

  it('can be used on the same role of another person', () => {
    show(aPerson({ roles: [held('admin')] }), ADMIN);

    expect(roleSwitch('Admin').disabled).toBe(false);
  });
});

describe('the role switches of a deactivated person', () => {
  const ADMIN = viewerWith('admin');
  const gone = aPerson({ status: 'deactivated', roles: [held('author')] });

  it('give nothing new, and say why', () => {
    show(gone, ADMIN);

    expect(roleSwitch('Manager').disabled).toBe(true);
    expect(roleSwitch('Admin').disabled).toBe(true);
    expect(roleSwitch('Auditor').disabled).toBe(true);
    expect(roles().getAllByText(BLOCK_COPY.deactivated)).toHaveLength(3);
  });

  it('read the reason out with each switch that is off', () => {
    show(gone, ADMIN);

    expect(describedSwitch('Manager', BLOCK_COPY.deactivated)).not.toBeNull();
    expect(describedSwitch('Admin', BLOCK_COPY.deactivated)).not.toBeNull();
    expect(describedSwitch('Creator', BLOCK_COPY.deactivated)).toBeNull();
  });

  it('still take away a role they hold', async () => {
    action.mockResolvedValue({ kind: 'done', person: aPerson({ status: 'deactivated' }) });
    show(gone, ADMIN);

    await userEvent.click(roleSwitch('Creator'));

    expect(action).toHaveBeenCalledWith(PERSON_ID, { kind: 'remove_role', role: 'author' });
  });

  it('say so when the API refuses a role for a person deactivated meanwhile', async () => {
    action.mockResolvedValue({ kind: 'refused', reason: 'deactivated', person: gone });
    show(aPerson(), ADMIN);

    await userEvent.click(roleSwitch('Manager'));
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Give role' }),
    );

    expect((await roles().findByRole('alert')).textContent).toBe(BLOCK_COPY.deactivated);
  });
});
