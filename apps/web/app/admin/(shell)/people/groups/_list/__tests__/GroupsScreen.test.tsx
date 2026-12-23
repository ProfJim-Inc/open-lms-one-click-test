import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderInTheme } from '../../../../../../../test/render';
import { GroupsScreen } from '../GroupsScreen';
import type { GroupRow, GroupsView } from '../load';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
const actions = vi.hoisted(() => ({ makeGroupAction: vi.fn() }));
vi.mock('../../_actions/actions', () => actions);
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/admin/people/groups',
}));

const FIRST = { q: null, after: null };
const SALES: GroupRow = {
  id: '22222222-2222-4222-8222-222222222201',
  name: 'Field sales',
  source: 'manual',
  memberCount: 12,
};
const ENGINEERS: GroupRow = {
  id: '22222222-2222-4222-8222-222222222202',
  name: 'Engineering',
  source: 'scim',
  memberCount: 1,
};
type Rows = Extract<GroupsView, { kind: 'rows' }>;
const rows = (changes: Partial<Rows> = {}): Rows => ({
  kind: 'rows',
  state: FIRST,
  rows: [SALES, ENGINEERS],
  next: null,
  recovered: false,
  ...changes,
});
const DOWN = { kind: 'unavailable', reason: 'network' } as const;
const show = (view: GroupsView, canManage = true, more = {}) =>
  renderInTheme(<GroupsScreen view={view} canManage={canManage} {...more} />);
const table = () => within(screen.getByRole('table', { name: 'Groups' }));
const name = () => screen.getByRole('textbox', { name: 'Name' });
const cards = () => within(screen.getByRole('list', { name: 'Groups', hidden: true }));

beforeEach(() => {
  Object.values(router).forEach((mock) => mock.mockReset());
  window.sessionStorage.clear();
});
afterEach(cleanup);

describe('the groups list', () => {
  it('is the Groups half of the People section', () => {
    show(rows());
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Your groups');
    const sections = within(screen.getByRole('tablist', { name: 'People and groups' }));
    expect(sections.getByRole('tab', { name: 'Groups', selected: true })).toBeTruthy();
    expect(sections.getByRole('tab', { name: 'People' }).getAttribute('href')).toBe(
      '/admin/people',
    );
  });

  it('links each group, says who keeps it and how many people are in it', () => {
    show(rows());
    expect(table().getByRole('link', { name: 'Field sales' }).getAttribute('href')).toBe(
      `/admin/people/groups/${SALES.id}`,
    );
    expect(table().getByText('Made by hand')).toBeTruthy();
    expect(table().getByText('Kept by sync')).toBeTruthy();
    expect(table().getByText('12 people')).toBeTruthy();
    expect(table().getByText('1 person')).toBeTruthy();
  });

  it('lists the same groups as cards for a phone', () => {
    show(rows());
    expect(
      cards()
        .getAllByRole('link', { hidden: true })
        .map((link) => link.getAttribute('href')),
    ).toEqual([`/admin/people/groups/${SALES.id}`, `/admin/people/groups/${ENGINEERS.id}`]);
  });

  it('offers a new group only to someone who may manage people', () => {
    show(rows(), false);
    expect(screen.queryByRole('button', { name: 'New group' })).toBeNull();
  });

  it('makes a group in a dialog and goes to it; a second time starts empty', async () => {
    actions.makeGroupAction.mockResolvedValue({ kind: 'created', id: SALES.id });
    show(rows());
    await userEvent.click(screen.getByRole('button', { name: 'New group' }));
    await userEvent.type(name(), 'Half typed');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: 'New group' }));
    expect((name() as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(name());
    await userEvent.type(name(), 'Night shift');
    await userEvent.click(screen.getByRole('button', { name: 'Make group' }));
    expect(actions.makeGroupAction).toHaveBeenCalledWith({
      name: 'Night shift',
      description: null,
    });
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(`/admin/people/groups/${SALES.id}?created=1`),
    );
  });

  it('searches the groups by name as the address', async () => {
    show(rows());
    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search groups by name' }),
      'sal{Enter}',
    );
    expect(router.replace).toHaveBeenCalledWith('/admin/people/groups?q=sal', { scroll: false });
  });

  it('goes to the next page and says how many are on this one', async () => {
    show(rows({ next: 'c2' }));
    expect(screen.getByText('2 groups on this page')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(router.push).toHaveBeenCalledWith('/admin/people/groups?after=c2', { scroll: false });
  });
});

describe('when there are no groups to show', () => {
  it('says there are none yet, with nothing to search', () => {
    show(rows({ rows: [] }));
    expect(screen.getByText('No groups yet')).toBeTruthy();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'New group' })).toBeTruthy();
  });

  it('repeats a search that matched nothing, and offers to clear it', () => {
    show(rows({ rows: [], state: { q: 'zzz', after: null } }));
    expect(screen.getByText('No groups match that search')).toBeTruthy();
    expect(screen.getByText(/Nothing was found for “zzz”/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Clear search' }).getAttribute('href')).toBe(
      '/admin/people/groups',
    );
  });

  it('says why the list could not be loaded, with a way to try again', () => {
    show({ kind: 'problem', state: FIRST, problem: DOWN });
    const reason = within(screen.getByRole('alert'));
    expect(reason.getByText('We could not reach the server')).toBeTruthy();
    expect(reason.getByText(/The groups could not be loaded/)).toBeTruthy();
    expect(screen.queryByText(/groups? shown/)).toBeNull();
  });

  it('keeps what was typed, and focus, when the answer is a failure', async () => {
    const { rerender } = show(rows());
    const search = screen.getByRole('searchbox') as HTMLInputElement;
    await userEvent.type(search, 'sal');
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    await userEvent.type(search, 'es');
    const view = { kind: 'problem', state: { q: 'sal', after: null }, problem: DOWN } as const;
    rerender(<GroupsScreen view={view} canManage />);
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('sales');
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));
  });

  it('has nothing to search once access is gone', () => {
    show({ kind: 'problem', state: FIRST, problem: { kind: 'forbidden' } });
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('says a deleted group is gone, once', () => {
    show(rows(), true, { deleted: true });
    expect(screen.getByText('The group was deleted. Its people were not.')).toBeTruthy();
  });
});
