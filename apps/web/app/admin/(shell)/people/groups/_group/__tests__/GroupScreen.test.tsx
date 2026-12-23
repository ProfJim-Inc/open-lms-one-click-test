import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aGroup, GROUP_ID, MEMBER_ID } from '../../../../../../../test/groups';
import { renderInTheme } from '../../../../../../../test/render';
import { GroupScreen, type GroupScreenProps } from '../GroupScreen';
import type { GroupView, MemberRow } from '../load';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/' }));
const actions = vi.hoisted(() => ({
  changeGroupAction: vi.fn(),
  deleteGroupAction: vi.fn(),
  addMembersAction: vi.fn(),
  removeMembersAction: vi.fn(),
}));
vi.mock('../../_actions/actions', () => actions);
const find = vi.fn();
const found = (body: object) => Promise.resolve(Response.json(body));

const LENA: MemberRow = {
  id: MEMBER_ID,
  name: 'Lena Okafor',
  email: 'lena.okafor@example.org',
  status: 'active',
  sources: ['manual'],
};
const TOMAS: MemberRow = {
  id: '11111111-1111-4111-8111-111111111112',
  name: 'Tomas Lind',
  email: 'tomas.lind@example.org',
  status: 'deactivated',
  sources: ['scim'],
};
const NOBODY = { kind: 'missing' } as const;
const view = (group = {}, members: MemberRow[] = [LENA, TOMAS]): GroupView => ({
  kind: 'group',
  group: aGroup(group),
  members: {
    kind: 'rows',
    state: { q: null, after: null },
    rows: members,
    next: null,
    recovered: false,
  },
});
const screenOf = (props: Partial<GroupScreenProps> = {}) => (
  <GroupScreen view={view()} canManage {...props} />
);
const show = (props: Partial<GroupScreenProps> = {}) => renderInTheme(screenOf(props));
const button = (name: string) => screen.getByRole('button', { name });
const table = () => within(screen.getByRole('table', { name: 'Members' }));
const click = (name: string) => userEvent.click(button(name));
const refused = (reason: string) => ({ kind: 'refused', reason, requestId: null });
const confirm = async (name: string) =>
  userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name }));

beforeEach(() => {
  [...Object.values(router), ...Object.values(actions)].forEach((mock) => mock.mockReset());
  window.sessionStorage.clear();
  find.mockReset();
  vi.stubGlobal('fetch', find);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('a group made by hand', () => {
  it('names the group and lists its people with how they are in', () => {
    show();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Field sales');
    expect(table().getByRole('link', { name: 'Lena Okafor' }).getAttribute('href')).toBe(
      `/admin/people/${MEMBER_ID}`,
    );
    expect(table().getByText('Added by hand')).toBeTruthy();
    expect(table().getByText('From the sync')).toBeTruthy();
    expect(table().getByText('Deactivated')).toBeTruthy();
  });

  it('says that an added person has yet to sign in, not that they were added to the group', () => {
    const waiting = { ...LENA, status: 'invited' } as const;
    show({ view: view({}, [waiting]) });
    expect(table().getByText('Added')).toBeTruthy();
    expect(table().getByText('Has not signed in yet.')).toBeTruthy();
    expect(screen.getByText('Not signed in yet, added by hand')).toBeTruthy();
  });

  it('sends only what changed, says so and goes back to Edit', async () => {
    actions.changeGroupAction.mockResolvedValue({ kind: 'saved', group: aGroup() });
    show();
    await click('Edit');
    await userEvent.clear(screen.getByRole('textbox', { name: 'Description' }));
    await click('Save');
    expect(actions.changeGroupAction).toHaveBeenCalledWith(GROUP_ID, { description: null });
    expect(await screen.findByText('Saved.')).toBeTruthy();
    expect(document.activeElement).toBe(button('Edit'));
  });

  it('sends nothing when nothing changed', async () => {
    show();
    await click('Edit');
    await click('Save');
    expect(actions.changeGroupAction).not.toHaveBeenCalled();
    expect(button('Edit')).toBeTruthy();
  });

  it('checks the name before sending, and goes to it', async () => {
    show();
    await click('Edit');
    const name = screen.getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, '   ');
    await click('Save');
    expect(
      screen.getByText('Give the group a name of up to 200 characters, with no hidden ones.'),
    ).toBeTruthy();
    expect(document.activeElement).toBe(name);
    expect(actions.changeGroupAction).not.toHaveBeenCalled();
  });

  it('puts a name clash on the name and keeps what was typed', async () => {
    actions.changeGroupAction.mockResolvedValue(refused('name_taken'));
    show();
    await click('Edit');
    const name = screen.getByRole('textbox', { name: 'Name' });
    await userEvent.type(name, ' north');
    await click('Save');
    expect(await screen.findByText(/Another group already has this name/)).toBeTruthy();
    expect((name as HTMLInputElement).value).toBe('Field sales north');
  });

  it('says so when no answer came back', async () => {
    actions.changeGroupAction.mockRejectedValue(new Error('gone'));
    show();
    await click('Edit');
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), ' 2');
    await click('Save');
    expect(await screen.findByText(/we do not know whether this was saved/)).toBeTruthy();
  });
});

describe('removing a person', () => {
  it('is offered only for someone added by hand', () => {
    show();
    expect(table().getByRole('button', { name: 'Remove Lena Okafor' })).toBeTruthy();
    expect(table().queryByRole('button', { name: 'Remove Tomas Lind' })).toBeNull();
  });

  it('keeps focus in the list once the person and their button are gone', async () => {
    actions.removeMembersAction.mockResolvedValue({
      kind: 'removed',
      outcome: { removed: [MEMBER_ID], stillMembers: [], notMembers: [] },
    });
    const { rerender } = show();
    await userEvent.click(table().getByRole('button', { name: 'Remove Lena Okafor' }));
    await confirm('Remove');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    rerender(screenOf({ view: view({}, [TOMAS]) }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Members list' })),
    );
  });

  it('asks first, then says what became of them', async () => {
    actions.removeMembersAction.mockResolvedValue({
      kind: 'removed',
      outcome: { removed: [MEMBER_ID], stillMembers: [], notMembers: [] },
    });
    show();
    await userEvent.click(table().getByRole('button', { name: 'Remove Lena Okafor' }));
    expect(actions.removeMembersAction).not.toHaveBeenCalled();
    await confirm('Remove');
    expect(actions.removeMembersAction).toHaveBeenCalledWith(GROUP_ID, [MEMBER_ID]);
    expect(await screen.findByText('Lena Okafor was removed from this group.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  it('says a sync still keeps them', async () => {
    actions.removeMembersAction.mockResolvedValue({
      kind: 'removed',
      outcome: {
        removed: [],
        stillMembers: [{ personId: MEMBER_ID, sources: ['scim'] }],
        notMembers: [],
      },
    });
    show();
    await userEvent.click(table().getByRole('button', { name: 'Remove Lena Okafor' }));
    await confirm('Remove');
    expect(await screen.findByText(/a sync still keeps them in this group/)).toBeTruthy();
  });
});

describe('adding a person', () => {
  const pick = async (): Promise<void> => {
    await userEvent.click(screen.getByRole('button', { name: /^Add a person/ }));
    await userEvent.click(await screen.findByRole('option', { name: /Asha Rao/ }));
  };
  const ASHA = { id: LENA.id, name: 'Asha Rao', email: 'asha.rao@example.org', status: 'active' };

  it('does not call someone added who is only waiting to sign in', async () => {
    const people = [{ ...ASHA, status: 'invited' }];
    find.mockImplementation(() => found({ kind: 'found', people, next: null }));
    show();
    await userEvent.click(screen.getByRole('button', { name: /^Add a person/ }));
    const option = await screen.findByRole('option', { name: /Asha Rao/ });
    expect(option.textContent).toContain('asha.rao@example.org · Not signed in yet');
  });

  it('asks for a person before anything is sent', async () => {
    show();
    await click('Add to group');
    expect(screen.getByText('Choose a person to add.')).toBeTruthy();
    expect(actions.addMembersAction).not.toHaveBeenCalled();
  });

  it.each([
    [{ added: [ASHA.id], alreadyMembers: [], notAdded: [] }, 'Asha Rao was added.'],
    [{ added: [], alreadyMembers: [ASHA.id], notAdded: [] }, 'Asha Rao was already in this group.'],
    [
      { added: [], alreadyMembers: [], notAdded: [{ personId: ASHA.id, reason: 'deactivated' }] },
      'Asha Rao is deactivated, so they cannot be added.',
    ],
  ])('says what became of them', async (outcome, text) => {
    find.mockImplementation(() => found({ kind: 'found', people: [ASHA], next: null }));
    actions.addMembersAction.mockResolvedValue({ kind: 'added', outcome });
    show();
    await pick();
    await click('Add to group');
    expect(actions.addMembersAction).toHaveBeenCalledWith(GROUP_ID, [ASHA.id]);
    expect(await screen.findByText(text)).toBeTruthy();
  });
});

describe('when the people to add cannot be listed', () => {
  it.each([
    [() => found({ kind: 'problem', reason: 'too_long' }), 'Keep the search to 100 characters.'],
    [() => Promise.reject(new TypeError('offline')), /could not reach the server, so the people/],
    [() => Promise.resolve(new Response('', { status: 500 })), /could not be listed. Try again/],
  ])('says so without talking about saving', async (answer, text) => {
    find.mockImplementation(answer);
    show();
    await userEvent.click(screen.getByRole('button', { name: /^Add a person/ }));
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByText(/saved/)).toBeNull();
  });
});

describe('a change overtaken by someone else', () => {
  const expectReasonHasFocus = async (text: string): Promise<void> => {
    const reason = screen.getByRole('alert');
    expect(reason.textContent).toContain(text);
    await waitFor(() => expect(document.activeElement).toBe(reason.parentElement));
  };

  it('sends only what this form changed after another admin renamed the group', async () => {
    actions.changeGroupAction.mockResolvedValue({ kind: 'saved', group: aGroup() });
    const { rerender } = show();
    await click('Edit');
    rerender(screenOf({ view: view({ name: 'Road sales' }) }));
    const description = screen.getByRole('textbox', { name: 'Description' });
    await userEvent.clear(description);
    await userEvent.type(description, 'New words');
    await click('Save');
    expect(actions.changeGroupAction).toHaveBeenCalledWith(GROUP_ID, { description: 'New words' });
  });

  it('keeps the reason and focus when a sync takes the group and the form goes', async () => {
    actions.changeGroupAction.mockResolvedValue(refused('synced'));
    const { rerender } = show();
    await click('Edit');
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), ' 2');
    await click('Save');
    await screen.findByRole('alert');
    rerender(screenOf({ view: view({ source: 'scim' }) }));
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    await expectReasonHasFocus('A sync keeps this group now');
  });

  it('keeps the reason and focus when the Delete button goes', async () => {
    actions.deleteGroupAction.mockResolvedValue(refused('not_allowed'));
    const { rerender } = show();
    await click('Delete group');
    await confirm('Delete group');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    rerender(screenOf({ canManage: false }));
    expect(screen.queryByRole('button', { name: 'Delete group' })).toBeNull();
    await expectReasonHasFocus('You are not allowed to change groups');
  });
});

describe('deleting', () => {
  it('says how many people are in it, then goes to the list', async () => {
    actions.deleteGroupAction.mockResolvedValue({ kind: 'deleted' });
    show();
    await click('Delete group');
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain('2 people are in it. They stay in your organisation.');
    await confirm('Delete group');
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/admin/people/groups?deleted=1'));
  });

  it.each([
    ['synced', /A sync keeps this group now/],
    ['in_use', /Courses or learning paths are assigned to this group.*under "Assigned to"/],
  ])('says why it was refused: %s', async (reason, text) => {
    actions.deleteGroupAction.mockResolvedValue(refused(reason));
    show();
    await click('Delete group');
    await confirm('Delete group');
    expect(await screen.findByText(text)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('a group a sync keeps, and a viewer who may only read', () => {
  it('says the sync keeps it and offers no edit, add or delete', () => {
    show({ view: view({ source: 'scim' }) });
    expect(screen.getByText(/Your identity provider keeps this group up to date/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add to group' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete group' })).toBeNull();
    expect(table().getByRole('button', { name: 'Remove Lena Okafor' })).toBeTruthy();
  });

  it.each([
    ['manual', true],
    ['scim', false],
  ])('says what removing does to courses, for a %s group', async (source, canAddBack) => {
    show({ view: view({ source }) });
    await userEvent.click(table().getByRole('button', { name: 'Remove Lena Okafor' }));
    const text = (await screen.findByRole('alertdialog')).textContent ?? '';
    expect(text).toContain('courses they have only through it are taken away');
    expect(text.includes('add them again')).toBe(canAddBack);
  });

  it('offers a reader nothing to change, and says why', () => {
    show({ canManage: false });
    expect(screen.getByText(/You can see groups but not change them/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(table().queryByRole('button', { name: /Remove/ })).toBeNull();
  });
});

describe('when there is no group to show', () => {
  it('tells an address nobody has from a group that went while it was open', () => {
    const { rerender } = show();
    rerender(screenOf({ view: NOBODY }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'This group no longer exists',
    );
    cleanup();
    show({ view: NOBODY });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('This group does not exist');
  });

  it('invites adding the first person, and keeps the group when its people fail to load', () => {
    show({ view: view({ memberCount: 0 }, []) });
    expect(screen.getByText('Nobody is in this group yet')).toBeTruthy();
    cleanup();
    const members = {
      kind: 'problem',
      state: { q: 'len', after: null },
      problem: { kind: 'unavailable', reason: 'network' },
    } as const;
    show({ view: { kind: 'group', group: aGroup(), members } });
    expect(
      within(screen.getByRole('alert')).getByText(/The members could not be loaded/),
    ).toBeTruthy();
    const search = screen.getByRole('searchbox', { name: 'Search members by name or email' });
    expect((search as HTMLInputElement).value).toBe('len');
    expect(button('Edit')).toBeTruthy();
  });
});
