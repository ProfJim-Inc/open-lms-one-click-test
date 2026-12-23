import type { Person, Role } from '@open-lms/contracts';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personWith } from '../../../../../../test/me';
import { aPerson, held } from '../../../../../../test/people';
import { renderInTheme } from '../../../../../../test/render';
import { changePersonAction } from '../../../people/_actions/actions';
import type { Viewer } from '../../../people/_person/rules';
import { findPeopleAction } from '../../../people/_pick/actions';
import { MATRIX } from '../../_copy/matrix';
import type { RolesState } from '../../_state/address';
import type { HoldersView, RolesView } from '../../_state/load';
import { RolesScreen } from '../RolesScreen';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../../people/_actions/actions', () => ({ changePersonAction: vi.fn() }));
vi.mock('../../../people/_pick/actions', () => ({ findPeopleAction: vi.fn() }));
vi.mock('../../_actions/actions', () => ({
  findUnitsAction: vi.fn(),
  changeUnitRoleAction: vi.fn(),
}));

const viewerWith = (...roles: Role[]): Viewer => {
  const me = personWith(...roles);
  return { id: me.id, permissions: me.permissions };
};
const ADMIN = viewerWith('admin');
const IT_ADMIN = viewerWith('it_admin');
const AUTHOR = aPerson({ roles: [held('author')] });
const SYNCED = aPerson({
  id: '11111111-1111-4111-8111-111111111102',
  displayName: 'Rosa Lind',
  email: 'rosa.lind@example.org',
  roles: [held('author', 'scim')],
});
const NEWCOMER = aPerson({
  id: '11111111-1111-4111-8111-111111111103',
  displayName: 'Tomas Berg',
  email: 'tomas.berg@example.org',
});

const counts = (author = 2) =>
  (['it_admin', 'admin', 'author', 'manager', 'auditor'] as const).map((role) => ({
    role,
    count: role === 'author' ? author : 1,
    more: false,
  }));
const people = (...list: Person[]): HoldersView => ({
  kind: 'people',
  people: list,
  next: null,
  recovered: false,
});
function show(
  role: Role,
  holders: HoldersView,
  viewer: Viewer = ADMIN,
  after: string | null = null,
) {
  const state: RolesState = { role, after, unit: null };
  const view: RolesView = {
    state,
    counts: counts(),
    learners: 1284,
    holders,
    unit: null,
    noUnits: false,
  };
  return renderInTheme(<RolesScreen view={view} viewer={viewer} />);
}
const click = (element: HTMLElement) => userEvent.click(element);
/** The announcement holding this text; a page may have other, empty ones. */
const answered = async (role: 'status' | 'alert', text: RegExp): Promise<HTMLElement> =>
  waitFor(() => {
    const match = screen.getAllByRole(role).find((node) => text.test(node.textContent ?? ''));
    if (!match) {
      throw new Error(`nothing says ${text}`);
    }
    return match;
  });

beforeEach(() => {
  vi.mocked(changePersonAction).mockReset();
  vi.mocked(findPeopleAction).mockReset();
  Object.values(router).forEach((mock) => mock.mockReset());
});
afterEach(cleanup);

// jsdom knows no container widths, so it sees the narrow page and the table is not drawn.
const HIDDEN = { hidden: true } as const;
const wideTable = () => screen.getByRole('table', { ...HIDDEN, name: 'Who can do what' });

describe('the roles page', () => {
  it('heads the page as designed', () => {
    show('author', people(AUTHOR));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Who can do what');
  });

  it('shows how many hold each role under its name, and how many can learn', () => {
    show('author', people(AUTHOR));
    const table = within(wideTable());
    expect(table.getAllByRole('columnheader', HIDDEN).map((cell) => cell.textContent)).toEqual([
      'What they may do',
      'Learner 1,284',
      'Manager 1 person',
      'Creator 2 people',
      'Admin 1 person',
      'IT admin 1 person',
      'Auditor 1 person',
    ]);
  });

  it('says of a holder who has yet to sign in what "Added" means', () => {
    show('author', people({ ...AUTHOR, status: 'invited' }, SYNCED));
    expect(screen.getByText('Added')).toBeTruthy();
    expect(screen.getAllByText('Has not signed in yet.')).toHaveLength(1);
  });

  it('ticks what each role may do, in words a screen reader says', () => {
    show('author', people(AUTHOR));
    const table = within(wideTable());
    const row = table.getByText('Add courses').closest('tr') as HTMLElement;
    expect(
      within(row)
        .getAllByRole('cell', HIDDEN)
        .map((cell) => cell.textContent),
    ).toEqual(['Add courses', '-No', '-No', 'Yes', 'Yes', 'Yes', '-No']);
  });

  it('says Read where a role only looks', () => {
    show('author', people(AUTHOR));
    const row = within(wideTable())
      .getByText('People, teams and roles')
      .closest('tr') as HTMLElement;
    const said = within(row)
      .getAllByRole('cell', HIDDEN)
      .map((cell) => cell.textContent);
    expect(said).toEqual(['People, teams and roles', '-No', 'Read', '-No', 'Yes', 'Yes', 'Read']);
  });

  it('turns round for a narrow page: a closed card per role, with how much it may do', () => {
    show('author', people(AUTHOR));
    const cards = within(screen.getByRole('list', { name: 'Who can do what' }));
    expect(cards.getAllByRole('button').map((button) => button.textContent)).toEqual([
      `Learner1,284 people, can do 1 of ${MATRIX.length}`,
      `Manager1 person, can do 3 of ${MATRIX.length}`,
      `Creator2 people, can do 2 of ${MATRIX.length}`,
      `Admin1 person, can do ${MATRIX.length - 1} of ${MATRIX.length}`,
      `IT admin1 person, can do ${MATRIX.length} of ${MATRIX.length}`,
      `Auditor1 person, can do 4 of ${MATRIX.length}`,
    ]);
    expect(cards.queryByRole('list')).toBeNull();
  });

  it('opens a card to every permission, saying Yes or No', async () => {
    show('author', people(AUTHOR));
    const toggle = screen.getByRole('button', { name: /^Creator/, expanded: false });
    await click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const allowed = within(screen.getByRole('list', { name: 'What Creator may do' }));
    const said = allowed.getAllByRole('listitem').map((item) => item.textContent);
    expect(said).toHaveLength(MATRIX.length);
    expect(said).toContain('Add coursesYes');
    expect(said).toContain('People, teams and rolesNo');
  });
});

describe('who holds a role', () => {
  it('lists the holders with Remove only where the API would allow it', () => {
    show('author', people(AUTHOR, SYNCED));
    const list = within(screen.getByRole('list', { name: 'People with the Creator role' }));
    expect(list.getAllByRole('listitem')).toHaveLength(2);
    expect(
      list.getByRole('button', { name: 'Remove the Creator role from Farid Haddad' }),
    ).toBeTruthy();
    expect(list.queryByRole('button', { name: /from Rosa Lind/ })).toBeNull();
    expect(getComputedStyle(list.getByText('rosa.lind@example.org')).whiteSpace).toBe('nowrap');
    expect(list.getByText(/Given by your directory sync/)).toBeTruthy();
  });

  it('changes the role shown through the address', async () => {
    show('author', people(AUTHOR));
    await click(screen.getByRole('tab', { name: /^Admin/ }));
    await userEvent.keyboard('{Enter}');
    expect(router.push).toHaveBeenCalledWith('/admin/roles?role=admin', { scroll: false });
  });

  it('says so when no one holds the role', () => {
    show('manager', people());
    expect(screen.getByText('No one has the Manager role yet.')).toBeTruthy();
  });

  it('removes a role and says so where the row was', async () => {
    vi.mocked(changePersonAction).mockResolvedValue({ kind: 'done', person: aPerson() });
    show('author', people(AUTHOR));
    await click(screen.getByRole('button', { name: 'Remove the Creator role from Farid Haddad' }));
    expect(changePersonAction).toHaveBeenCalledWith(AUTHOR.id, {
      kind: 'remove_role',
      role: 'author',
    });
    expect((await answered('status', /no longer has the Creator role/)).textContent).toBe(
      'Farid Haddad no longer has the Creator role.',
    );
    expect(router.refresh).toHaveBeenCalled();
  });

  it('shows a refusal next to the holder', async () => {
    vi.mocked(changePersonAction).mockResolvedValue({
      kind: 'refused',
      reason: 'last_it_admin',
      person: AUTHOR,
    });
    show('author', people(AUTHOR));
    await click(screen.getByRole('button', { name: /^Remove the Creator role/ }));
    expect((await screen.findByRole('alert')).textContent).toContain('last active IT admin');
  });

  it('does not offer the IT admin role to an admin', () => {
    show('it_admin', people(), ADMIN);
    expect(screen.queryByRole('button', { name: /^Give the IT admin role/ })).toBeNull();
    expect(screen.getByText(/This role allows more than your own roles do/)).toBeTruthy();
  });

  it.each([
    ['Next', '/admin/roles?role=author&after=c2'],
    ['First page', '/admin/roles?role=author'],
  ])('goes to the %s of the holders', async (name, href) => {
    show('author', { ...people(AUTHOR), next: 'c2' } as HoldersView, ADMIN, 'c1');
    await click(screen.getByRole('button', { name }));
    expect(router.push).toHaveBeenCalledWith(href, { scroll: false });
  });

  it('brings the top of the holders into view once the next page is shown', async () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    const { rerender } = show('author', { ...people(AUTHOR), next: 'c2' } as HoldersView);
    await click(screen.getByRole('button', { name: 'Next' }));
    const state: RolesState = { role: 'author', after: 'c2', unit: null };
    const view: RolesView = {
      state,
      counts: counts(),
      learners: null,
      holders: people(SYNCED),
      unit: null,
      noUnits: false,
    };
    rerender(<RolesScreen view={view} viewer={ADMIN} />);
    expect(scrolled.mock.contexts).toEqual([screen.getByRole('region', { name: 'Role holders' })]);
  });

  it('says a page is past the end, and leads back, when its last holder went', () => {
    show('author', people(), ADMIN, 'c1');
    expect(screen.queryByText(/No one has the Creator role/)).toBeNull();
    expect(screen.getByText('This page is past the end of the list.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'First page' })).toBeTruthy();
  });

  it('says so when the person was removed meanwhile, and asks for the list again', async () => {
    vi.mocked(changePersonAction).mockResolvedValue({ kind: 'gone' });
    show('author', people(AUTHOR));
    await click(screen.getByRole('button', { name: /^Remove the Creator role/ }));
    expect(await answered('status', /Farid Haddad no longer exists here/)).toBeTruthy();
    expect(router.refresh).toHaveBeenCalled();
  });
});

describe('giving a role', () => {
  async function pick(person: Person): Promise<void> {
    vi.mocked(findPeopleAction).mockResolvedValue({ kind: 'found', items: [person], next: null });
    await click(screen.getByRole('button', { name: /^Give the Creator role/ }));
    await userEvent.type(screen.getByRole('combobox', { name: 'Find a person' }), 'tom');
    await click(await screen.findByRole('option', { name: /Tomas Berg|Farid Haddad/ }));
  }

  it('asks first, then gives the role and says so', async () => {
    vi.mocked(changePersonAction).mockResolvedValue({
      kind: 'done',
      person: { ...NEWCOMER, roles: [held('author')] },
    });
    show('author', people(AUTHOR), IT_ADMIN);
    await pick(NEWCOMER);
    const dialog = within(screen.getByRole('alertdialog'));
    expect(dialog.getByText('Give Tomas Berg the Creator role?')).toBeTruthy();
    await click(dialog.getByRole('button', { name: 'Give role' }));
    expect(changePersonAction).toHaveBeenCalledWith(NEWCOMER.id, {
      kind: 'give_role',
      role: 'author',
    });
    expect((await answered('status', /now has/)).textContent).toBe(
      'Tomas Berg now has the Creator role.',
    );
  });

  it.each([
    ['alert', 'check_device'],
    ['status', 'asked'],
  ] as const)('answers as an %s when the one-time code is %s', async (role, state) => {
    vi.mocked(changePersonAction).mockResolvedValue({
      kind: 'done',
      person: { ...NEWCOMER, roles: [held('author')] },
      signInCode: { state, serverRole: 'lms-admin' },
    });
    show('author', people(AUTHOR), IT_ADMIN);
    await pick(NEWCOMER);
    await click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Give role' }));
    expect(await answered(role, /now has the Creator role.*one-time code/)).toBeTruthy();
  });

  it('lets the same person be tried again after a failure', async () => {
    vi.mocked(changePersonAction).mockResolvedValue({ kind: 'failed', requestId: null });
    show('author', people(AUTHOR), IT_ADMIN);
    await pick(NEWCOMER);
    await click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Give role' }));
    expect(await answered('alert', /./)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await pick(NEWCOMER);
    expect(screen.getByRole('alertdialog')).toBeTruthy();
  });

  it('sends nothing when the question is cancelled', async () => {
    show('author', people(AUTHOR), IT_ADMIN);
    await pick(NEWCOMER);
    await click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
    expect(changePersonAction).not.toHaveBeenCalled();
  });

  it('says at once when the person already has the role', async () => {
    show('author', people(AUTHOR), IT_ADMIN);
    await pick(AUTHOR);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'This person already has this role.',
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  describe('after Remove, to someone who was picked while they still had the role', () => {
    const removed: Person = { ...AUTHOR, roles: [] };
    const remove = () =>
      click(screen.getByRole('button', { name: 'Remove the Creator role from Farid Haddad' }));
    const FIELD = /^Give the Creator role/;

    it('no longer says they have it, and leaves the focus on what was done', async () => {
      vi.mocked(changePersonAction).mockResolvedValue({ kind: 'done', person: removed });
      show('author', people(AUTHOR), IT_ADMIN);
      await pick(AUTHOR);
      await remove();
      const said = await answered('status', /no longer has the Creator role/);
      expect(screen.queryByText('This person already has this role.')).toBeNull();
      expect(screen.getByRole('button', { name: FIELD }).textContent).not.toContain('Farid');
      expect(document.activeElement?.contains(said)).toBe(true);
    });

    it('lets them be picked again', async () => {
      vi.mocked(changePersonAction).mockResolvedValue({ kind: 'done', person: removed });
      show('author', people(AUTHOR), IT_ADMIN);
      await pick(AUTHOR);
      await remove();
      await answered('status', /no longer has/);
      await pick(removed);
      expect(screen.getByRole('alertdialog')).toBeTruthy();
    });

    it('clears each time, though the same sentence is said twice', async () => {
      vi.mocked(changePersonAction).mockResolvedValue({ kind: 'done', person: removed });
      show('author', people(AUTHOR), IT_ADMIN);
      for (let time = 0; time < 2; time += 1) {
        await pick(AUTHOR);
        await screen.findByText('This person already has this role.');
        await remove();
        await waitFor(() =>
          expect(screen.queryByText('This person already has this role.')).toBeNull(),
        );
      }
    });

    it('keeps a question open that was asked while the change was on its way', async () => {
      let finish: (result: Awaited<ReturnType<typeof changePersonAction>>) => void = () =>
        undefined;
      vi.mocked(changePersonAction).mockReturnValue(new Promise((resolve) => (finish = resolve)));
      show('author', people(AUTHOR), IT_ADMIN);
      await remove();
      await pick(NEWCOMER);
      finish({ kind: 'done', person: removed });
      await waitFor(() =>
        expect(screen.getByText('Farid Haddad no longer has the Creator role.')).toBeTruthy(),
      );
      expect(screen.getByRole('alertdialog')).toBeTruthy();
    });
  });

  it('reads that reason out with the field the person was picked in', async () => {
    show('author', people(AUTHOR), IT_ADMIN);
    await pick(AUTHOR);
    await screen.findByRole('alert');
    const field = screen.queryByRole('button', {
      name: /^Give the Creator role/,
      description: (described) => described.includes('This person already has this role.'),
    });
    expect(field).not.toBeNull();
  });
});
