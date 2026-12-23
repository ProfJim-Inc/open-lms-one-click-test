import type { OrgUnit } from '@open-lms/contracts';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { navigation, resetNavigation } from '../../../../../../test/next-navigation';
import { aChild, aMember, aUnit } from '../../../../../../test/org-units';
import { names, row, rows, show, tree } from '../../../../../../test/org-screen';
import { renderInTheme } from '../../../../../../test/render';
import { OrgScreen } from '../OrgScreen';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../_actions/actions', () => ({ changeUnitAction: vi.fn() }));

const NORTH = aUnit({ name: 'North', childCount: 2, memberCount: 3 });
const SOUTH = aUnit({ name: 'South' });
const HARBOUR = aChild(NORTH, { name: 'Harbour', childCount: 1 });
const MILL = aChild(NORTH, { name: 'Mill' });
const DOCK = aChild(HARBOUR, { name: 'Dock' });
const UNITS = [NORTH, SOUTH, HARBOUR, MILL, DOCK];

const many = (count: number, make: (name: string) => OrgUnit): OrgUnit[] =>
  Array.from({ length: count }, (_, index) => make(`Unit ${String(index + 1).padStart(2, '0')}`));

beforeEach(() => resetNavigation('/admin/organisation'));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the tree: opening units', () => {
  it('starts with the top units, closed, and asks for nothing more', () => {
    const { api } = show(UNITS);
    expect(names()).toEqual(['North', 'South']);
    expect(row('North').getAttribute('aria-expanded')).toBe('false');
    expect(row('South').hasAttribute('aria-expanded')).toBe(false);
    expect(api.asked).toHaveLength(0);
  });

  it('names a unit with its kind and how many people are in it', () => {
    show(UNITS);
    expect(within(tree()).getByRole('treeitem', { name: 'North division, 3 people' })).toBeTruthy();
    expect(row('North').hasAttribute('aria-label')).toBe(false);
  });

  it('loads what is under a unit when it is opened, once', async () => {
    const { user, api } = show(UNITS);
    row('North').focus();
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(names()).toEqual(['North', 'Harbour', 'Mill', 'South']));
    await user.keyboard('{ArrowLeft}{ArrowRight}');
    expect(api.asked.map(String)).toEqual([`view=units&parent=${NORTH.id}`]);
    expect(row('Harbour').getAttribute('aria-level')).toBe('2');
  });

  it('says when units cannot be loaded, and loads them on another try', async () => {
    const { user, api } = show(UNITS);
    api.down = true;
    row('North').focus();
    await user.keyboard('{ArrowRight}');
    const failed = await within(tree()).findByRole('treeitem', { name: /could not be loaded/ });
    api.down = false;
    await user.click(failed);
    await waitFor(() => expect(names()).toContain('Harbour'));
    await waitFor(() => expect(document.activeElement).toBe(row('Harbour')));
  });

  it('loads a long group page by page, keeping keyboard focus on the first new unit', async () => {
    const { user } = show(many(30, (name) => aUnit({ name })));
    expect(rows()).toHaveLength(26);
    row('Unit 25').focus();
    await user.keyboard('{End}{Enter}');
    await waitFor(() => expect(names()).toContain('Unit 30'));
    expect(document.activeElement).toBe(row('Unit 26'));
    expect(screen.getByText('5 units loaded').closest('[role="status"]')).toBeTruthy();
  });
});

describe('the tree: keyboard', () => {
  it('has one tab stop, which follows the arrows without choosing anything', async () => {
    const { user } = show(UNITS);
    row('North').focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(row('South'));
    expect(rows().filter((item) => item.tabIndex === 0)).toEqual([row('South')]);
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it('moves the focus also for a key that comes just as the tree was drawn', () => {
    function PressAtOnce() {
      useLayoutEffect(() => {
        row('North').focus();
        const down = { key: 'ArrowDown', bubbles: true, cancelable: true };
        row('North').dispatchEvent(new KeyboardEvent('keydown', down));
      }, []);
      return null;
    }
    const first = { ok: true as const, data: { items: [NORTH, SOUTH], nextCursor: null } };
    renderInTheme(
      <OrgScreen title="Teams" first={first} canManage>
        <PressAtOnce />
      </OrgScreen>,
    );
    expect(row('South').tabIndex).toBe(0);
    expect(document.activeElement).toBe(row('South'));
  });

  it('chooses the focused unit with Enter', async () => {
    const { user } = show(UNITS);
    row('North').focus();
    await user.keyboard('{Enter}');
    expect(navigation.push).toHaveBeenCalledWith(`/admin/organisation?unit=${NORTH.id}`, {
      scroll: false,
    });
    expect(row('North').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('region', { name: 'North' })).toBeTruthy();
  });

  it('goes to a unit by the letters it starts with', async () => {
    const { user } = show(UNITS);
    row('North').focus();
    await user.keyboard('so');
    expect(document.activeElement).toBe(row('South'));
  });

  it('leaves browser shortcuts alone', async () => {
    const { user } = show(UNITS);
    row('North').focus();
    await user.keyboard('{Control>}s{/Control}');
    expect(document.activeElement).toBe(row('North'));
  });
});

describe('the tree: a unit chosen by its address', () => {
  it('opens everything above it', async () => {
    show(UNITS, { unit: DOCK });
    await waitFor(() => expect(names()).toEqual(['North', 'Harbour', 'Dock', 'Mill', 'South']));
    expect(row('Dock').getAttribute('aria-selected')).toBe('true');
  });

  it('shows it though its page of the group is not loaded', async () => {
    const siblings = many(40, (name) => aChild(SOUTH, { name }));
    const last = siblings.at(-1) as OrgUnit;
    show([NORTH, { ...SOUTH, childCount: 40 }, ...siblings], { unit: last });
    await waitFor(() => expect(names()).toContain('Unit 40'));
    expect(names()).not.toContain('Unit 30');
  });

  it('says it was not found when it is gone or out of reach', () => {
    show(UNITS, { unit: aUnit() });
    expect(screen.getByText('This unit was not found')).toBeTruthy();
    expect(names()).toEqual(['North', 'South']);
  });
});

describe('searching the tree', () => {
  const search = () => screen.getByRole('searchbox', { name: 'Search divisions and teams' });

  it('lists what it finds with where each unit sits, and opens the one chosen', async () => {
    const { user } = show(UNITS);
    await user.type(search(), 'dock');
    const found = await screen.findByRole('button', { name: /Dock/ });
    expect(found.textContent).toContain('North / Harbour');
    await user.click(found);
    await waitFor(() => expect(document.activeElement).toBe(row('Dock')));
    expect((search() as HTMLInputElement).value).toBe('');
    expect(row('Dock').getAttribute('aria-selected')).toBe('true');
  });

  it('leaves the keyboard in the search box when it is cleared', async () => {
    const { user } = show(UNITS);
    await user.type(search(), 'dock');
    await user.click(await screen.findByRole('button', { name: /Dock/ }));
    await waitFor(() => expect(document.activeElement).toBe(row('Dock')));
    await user.type(search(), 'mill');
    await screen.findByRole('button', { name: /Mill/ });
    await user.clear(search());
    await waitFor(() => expect(tree()).toBeTruthy());
    expect(document.activeElement).toBe(search());
  });

  it('says what was not found, and clears the search from there', async () => {
    const { user } = show(UNITS);
    await user.type(search(), 'zebra');
    const said = await screen.findByText('Nothing found for "zebra"');
    const block = said.closest('[data-empty-state]') as HTMLElement;
    await user.click(within(block).getByRole('button', { name: 'Clear search' }));
    expect(names()).toEqual(['North', 'South']);
    expect((search() as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(search());
  });

  it('has no search box while there is nothing to search', () => {
    show([]);
    expect(screen.getByText('No divisions or teams yet')).toBeTruthy();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('says when the search failed, and tries again', async () => {
    const { user, api } = show(UNITS);
    api.down = true;
    await user.type(search(), 'mill');
    expect((await screen.findByRole('alert')).textContent).toContain(
      'We could not reach the server',
    );
    api.down = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: /Mill/ })).toBeTruthy();
  });
});

describe('what each person can do', () => {
  it('offers no change to a manager, who sees only their own part', () => {
    show([HARBOUR, DOCK], { canManage: false, unit: HARBOUR });
    expect(names()).toEqual(['Harbour']);
    expect(row('Harbour').getAttribute('aria-level')).toBe('1');
    expect(screen.queryByRole('button', { name: /Add|Rename|Move|Delete/ })).toBeNull();
  });

  it('starts an empty organisation with a way to add the first unit', () => {
    show([]);
    expect(screen.getByText('No divisions or teams yet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add division' })).toBeTruthy();
  });

  it('tells a reader of an empty organisation where units come from', () => {
    show([], { canManage: false });
    expect(screen.getByText('They show here once an admin adds them.')).toBeTruthy();
  });
});

describe('the people of a unit', () => {
  it('searches them, and lists the units below when asked', async () => {
    const members = [
      aMember(),
      aMember({ displayName: 'Imani Achebe', email: 'imani@example.org' }),
    ];
    const { user, api } = show(UNITS, { unit: NORTH, members });
    const list = screen.getByRole('list', { name: 'People in this unit' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    await user.type(screen.getByRole('searchbox', { name: 'Search people in this unit' }), 'imani');
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(1));
    await user.click(screen.getByRole('switch', { name: 'Include units below' }));
    await waitFor(() => expect(api.asked.at(-1)?.get('below')).toBe('true'));
  });

  it('says when no one is there', () => {
    show(UNITS, { unit: SOUTH });
    expect(screen.getByText('No one is in this unit yet.')).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
  });
});
