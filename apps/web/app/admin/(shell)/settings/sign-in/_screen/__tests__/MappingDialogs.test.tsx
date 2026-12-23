import { ROLES, type Role } from '@open-lms/contracts';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../../test/render';
import { aMapping, MAPPING_ID } from '../../../../../../../test/sign-in';
import {
  addMappingAction,
  changeMappingRoleAction,
  removeMappingAction,
} from '../../_actions/actions';
import type { ChangeReason } from '../../_copy/reasons';
import type { MappingRow } from '../../_state/load';
import { MappingsCard } from '../MappingsCard';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../_actions/actions', () => ({
  addMappingAction: vi.fn(),
  changeMappingRoleAction: vi.fn(),
  removeMappingAction: vi.fn(),
}));

const ROW: MappingRow = { ...aMapping(), unitName: null };
const card = (items: MappingRow[], roles: readonly Role[] = ROLES) => (
  <MappingsCard view={{ roles: [...roles], rows: { kind: 'list', items } }} />
);
const show = (items: MappingRow[] = [ROW], roles?: readonly Role[]) =>
  renderInTheme(card(items, roles));
const click = (element: HTMLElement) => userEvent.click(element);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const dialog = () => within(screen.getByRole('dialog'));
const choose = async (role: RegExp): Promise<void> => {
  await click(dialog().getByRole('combobox', { name: 'Role' }));
  await click(await screen.findByRole('option', { name: role }));
};
const refused = (reason: ChangeReason) => ({ kind: 'refused', reason, requestId: null }) as const;

beforeEach(() => {
  vi.mocked(addMappingAction).mockReset();
  vi.mocked(changeMappingRoleAction).mockReset();
  vi.mocked(removeMappingAction).mockReset();
  Object.values(router).forEach((mock) => mock.mockReset());
});
afterEach(cleanup);

describe('adding a mapping', () => {
  it('sends the group as it was typed with the chosen role, then says it was added', async () => {
    vi.mocked(addMappingAction).mockResolvedValue({ kind: 'added', id: MAPPING_ID });
    show([]);
    await click(button('Add a mapping'));
    await userEvent.type(dialog().getByRole('textbox', { name: 'Group path' }), '/LMS Admins ');
    await choose(/^Admin/);
    await click(dialog().getByRole('button', { name: 'Add mapping' }));
    expect(addMappingAction).toHaveBeenCalledWith({ groupPath: '/LMS Admins ', role: 'admin' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getAllByText('The mapping was added.').length).toBeGreaterThan(0);
    expect(router.refresh).toHaveBeenCalled();
  });

  it('takes a school group, and says how to write one', async () => {
    const group = 'saml:work-sso:Admins';
    vi.mocked(addMappingAction).mockResolvedValue({ kind: 'added', id: MAPPING_ID });
    show([]);
    await click(button('Add a mapping'));
    expect(dialog().getByText(/for example saml:work-sso:Admins/)).toBeTruthy();
    await userEvent.type(dialog().getByRole('textbox', { name: 'Group path' }), group);
    await choose(/^Admin/);
    await click(dialog().getByRole('button', { name: 'Add mapping' }));
    expect(addMappingAction).toHaveBeenCalledWith({ groupPath: group, role: 'admin' });
  });

  it('names what is missing, and sends nothing', async () => {
    show([]);
    await click(button('Add a mapping'));
    await click(dialog().getByRole('button', { name: 'Add mapping' }));
    expect(dialog().getByText(/^Give the full group path/)).toBeTruthy();
    expect(dialog().getByText('Choose a role.')).toBeTruthy();
    expect(document.activeElement).toBe(dialog().getByRole('textbox', { name: 'Group path' }));
    expect(addMappingAction).not.toHaveBeenCalled();
  });

  it('stays open and says so when the group already gives the role', async () => {
    vi.mocked(addMappingAction).mockResolvedValue(refused('duplicate'));
    show();
    await click(button('Add a mapping'));
    await userEvent.type(dialog().getByRole('textbox', { name: 'Group path' }), '/LMS-Admins');
    await choose(/^Admin/);
    await click(dialog().getByRole('button', { name: 'Add mapping' }));
    expect((await dialog().findByRole('alert')).textContent).toMatch(/already gives that role/);
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('puts the field the API refused on that field', async () => {
    vi.mocked(addMappingAction).mockResolvedValue({ kind: 'invalid', fields: ['groupPath'] });
    show([]);
    await click(button('Add a mapping'));
    await userEvent.type(dialog().getByRole('textbox', { name: 'Group path' }), '/LMS-Admins');
    await choose(/^Admin/);
    await click(dialog().getByRole('button', { name: 'Add mapping' }));
    expect(await dialog().findByText(/^Give the full group path/)).toBeTruthy();
  });

  it('offers only the roles this person may give', async () => {
    show([], ['author', 'manager']);
    await click(button('Add a mapping'));
    await click(dialog().getByRole('combobox', { name: 'Role' }));
    const names = (await screen.findAllByRole('option')).map((option) => option.textContent);
    expect(names).toEqual([expect.stringMatching(/^Creator/), expect.stringMatching(/^Manager/)]);
  });

  it('starts empty each time, and gives the focus back when it is closed', async () => {
    show([]);
    await click(button('Add a mapping'));
    await userEvent.type(dialog().getByRole('textbox', { name: 'Group path' }), '/Old');
    await click(dialog().getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(button('Add a mapping'));
    await click(button('Add a mapping'));
    const field = dialog().getByRole<HTMLInputElement>('textbox', { name: 'Group path' });
    expect(field.value).toBe('');
    expect(addMappingAction).not.toHaveBeenCalled();
  });
});

describe('changing the role a group gives', () => {
  it('starts on the role it gives now, and sends the new one', async () => {
    vi.mocked(changeMappingRoleAction).mockResolvedValue({ kind: 'changed' });
    show();
    await click(button('Change role for /LMS-Admins'));
    expect(dialog().getByRole('combobox', { name: 'Role' }).textContent).toContain('Admin');
    expect(dialog().queryByRole('textbox')).toBeNull();
    await choose(/^Creator/);
    await click(dialog().getByRole('button', { name: 'Save role' }));
    expect(changeMappingRoleAction).toHaveBeenCalledWith(MAPPING_ID, 'author');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getAllByText('The role was changed.').length).toBeGreaterThan(0);
  });

  it('sends nothing when the role is the one it gives now', async () => {
    show();
    await click(button('Change role for /LMS-Admins'));
    await click(dialog().getByRole('button', { name: 'Save role' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(changeMappingRoleAction).not.toHaveBeenCalled();
  });

  it('says why the role was not changed', async () => {
    vi.mocked(changeMappingRoleAction).mockResolvedValue(refused('change_refused'));
    show();
    await click(button('Change role for /LMS-Admins'));
    await choose(/^IT admin/);
    await click(dialog().getByRole('button', { name: 'Save role' }));
    expect((await dialog().findByRole('alert')).textContent).toMatch(/The role was not changed/);
  });
});

describe('removing a mapping', () => {
  const confirmation = () => within(screen.getByRole('alertdialog'));

  it('asks first, saying what is taken away', async () => {
    show();
    await click(button('Remove the mapping for /LMS-Admins'));
    expect(
      screen.getByRole('alertdialog', { name: 'Remove the mapping for /LMS-Admins?' }),
    ).toBeTruthy();
    expect(confirmation().getByText(/The Admin role this group gave is taken away/)).toBeTruthy();
    await click(confirmation().getByRole('button', { name: 'Cancel' }));
    expect(removeMappingAction).not.toHaveBeenCalled();
  });

  it('removes it and says so once the row is gone, with the focus on what was said', async () => {
    vi.mocked(removeMappingAction).mockResolvedValue({ kind: 'removed' });
    const { rerender } = show();
    await click(button('Remove the mapping for /LMS-Admins'));
    await click(confirmation().getByRole('button', { name: 'Remove mapping' }));
    expect(removeMappingAction).toHaveBeenCalledWith(MAPPING_ID);
    expect(router.refresh).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    rerender(card([]));
    const said = screen.getAllByText('The mapping was removed.');
    expect(
      said.some((element) => element.closest('[tabindex="-1"]') === document.activeElement),
    ).toBe(true);
    expect(screen.getByText('No groups are mapped yet')).toBeTruthy();
  });

  it('says why a mapping stays', async () => {
    vi.mocked(removeMappingAction).mockResolvedValue(refused('last_admin'));
    show();
    await click(button('Remove the mapping for /LMS-Admins'));
    await click(confirmation().getByRole('button', { name: 'Remove mapping' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/its only IT admin/);
    expect(screen.getByRole('list', { name: 'Groups that give a role' })).toBeTruthy();
  });

  it('dims the list while the change is on its way', async () => {
    let answer: (result: { kind: 'removed' }) => void = () => undefined;
    vi.mocked(removeMappingAction).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    show();
    await click(button('Remove the mapping for /LMS-Admins'));
    await click(confirmation().getByRole('button', { name: 'Remove mapping' }));
    const list = screen.getByRole('list', { name: 'Groups that give a role', hidden: true });
    expect(list.getAttribute('aria-busy')).toBe('true');
    answer({ kind: 'removed' });
    await waitFor(() => expect(list.getAttribute('aria-busy')).toBeNull());
  });
});
