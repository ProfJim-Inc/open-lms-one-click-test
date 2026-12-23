import type { OrgUnit } from '@open-lms/contracts';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { navigation, resetNavigation } from '../../../../../../test/next-navigation';
import { aChild, aHolder, aUnit } from '../../../../../../test/org-units';
import { changeUnitAction } from '../../_actions/actions';
import type { UnitChangeResult } from '../../_actions/change';
import { names, row, show } from '../../../../../../test/org-screen';

vi.mock(
  'next/navigation',
  async () => (await import('../../../../../../test/next-navigation')).navigationMock,
);
vi.mock('../../_actions/actions', () => ({ changeUnitAction: vi.fn() }));

const NORTH = aUnit({ name: 'North', childCount: 2 });
const SOUTH = aUnit({ name: 'South' });
const HARBOUR = aChild(NORTH, { name: 'Harbour', kind: 'division', childCount: 1 });
const MILL = aChild(NORTH, { name: 'Mill' });
const DOCK = aChild(HARBOUR, { name: 'Dock' });
const UNITS = [NORTH, SOUTH, HARBOUR, MILL, DOCK];
const NOTHING = {
  units: 0,
  people: 0,
  roles: false,
  rules: false,
  paths: false,
  mappings: false,
  other: false,
};

const answer = (result: UnitChangeResult) => vi.mocked(changeUnitAction).mockResolvedValue(result);
const refuse = (reason: 'name_taken' | 'inside_itself') =>
  answer({ kind: 'refused', refusal: { reason } });
const button = (name: string) => screen.getByRole('button', { name });
const place = (name: RegExp) => screen.findByRole('radio', { name });

const isOff = (radio: HTMLElement): boolean => radio.getAttribute('aria-disabled') === 'true';

beforeEach(() => {
  resetNavigation('/admin/organisation');
  vi.mocked(changeUnitAction).mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('renaming a unit', () => {
  const rename = async (name: string) => {
    const { user } = show(UNITS, { unit: SOUTH });
    await user.click(button('Rename'));
    const field = screen.getByRole('textbox', { name: 'Name' });
    await user.clear(field);
    if (name !== '') {
      await user.type(field, name);
    }
    await user.click(button('Save name'));
    return user;
  };

  it('sends the new name and shows it in the tree', async () => {
    answer({ kind: 'done', unit: { ...SOUTH, name: 'South coast' } });
    await rename('South coast');
    expect(changeUnitAction).toHaveBeenCalledWith({
      kind: 'rename',
      id: SOUTH.id,
      name: 'South coast',
    });
    await waitFor(() => expect(names()).toEqual(['North', 'South coast']));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('moves it to where its new name belongs in the tree, at once', async () => {
    answer({ kind: 'done', unit: { ...SOUTH, name: 'anchor' } });
    await rename('anchor');
    await waitFor(() => expect(names()).toEqual(['anchor', 'North']));
  });

  it('keeps the dialog and what was typed when the name is taken', async () => {
    refuse('name_taken');
    await rename('North');
    expect((await screen.findByRole('alert')).textContent).toContain('already has this name');
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' }).value).toBe('North');
    expect(names()).toEqual(['North', 'South']);
  });

  it('asks for a name before sending anything', async () => {
    await rename('');
    expect(screen.getByText('Give the unit a name.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Name' }));
    expect(changeUnitAction).not.toHaveBeenCalled();
  });

  it('closes, and says so, when the unit is gone', async () => {
    answer({ kind: 'gone' });
    await rename('South coast');
    await waitFor(() => expect(names()).toEqual(['North']));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(/no longer exists/).closest('[role="status"]')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(row('North')));
  });

  it('says so when the change could not be sent', async () => {
    vi.mocked(changeUnitAction).mockRejectedValue(new TypeError('no connection'));
    await rename('South coast');
    expect((await screen.findByRole('alert')).textContent).toContain('could not be sent');
  });
});

describe('moving a unit', () => {
  const openMove = async (unit: OrgUnit) => {
    const { user } = show(UNITS, { unit });
    await waitFor(() => expect(names()).toContain(unit.name));
    await user.click(button('Move'));
    return user;
  };

  it('moves it under the chosen unit, and shows it there', async () => {
    answer({
      kind: 'done',
      unit: { ...MILL, parentId: SOUTH.id, path: [{ id: SOUTH.id, name: 'South' }] },
    });
    const user = await openMove(MILL);
    await user.click(await place(/South/));
    await user.click(button('Move unit'));
    expect(changeUnitAction).toHaveBeenCalledWith({
      kind: 'move',
      id: MILL.id,
      parentId: SOUTH.id,
    });
    await waitFor(() => expect(names()).toEqual(['North', 'Harbour', 'South', 'Mill']));
  });

  it('moves it to the top', async () => {
    answer({ kind: 'done', unit: { ...MILL, parentId: null, path: [] } });
    const user = await openMove(MILL);
    await user.click(await place(/The top of the tree/));
    await user.click(button('Move unit'));
    expect(changeUnitAction).toHaveBeenCalledWith({ kind: 'move', id: MILL.id, parentId: null });
    await waitFor(() => expect(row('Mill').getAttribute('aria-level')).toBe('1'));
    expect(names()).toEqual(['Mill', 'North', 'Harbour', 'South']);
  });

  it('closes off the places it cannot go to, and says why', async () => {
    const user = await openMove(HARBOUR);
    expect(isOff(await place(/North/))).toBe(true);
    await user.type(screen.getByRole('searchbox', { name: 'Search for the new place' }), 'dock');
    expect(isOff(await place(/Dock/))).toBe(true);
    expect(screen.getByText('A unit cannot go under itself or inside itself')).toBeTruthy();
    expect(button('Move unit')).toHaveProperty('disabled', true);
  });

  it('says why when the API finds a cycle someone else made, and leaves the tree alone', async () => {
    refuse('inside_itself');
    const user = await openMove(HARBOUR);
    await user.click(await place(/South/));
    await user.click(button('Move unit'));
    expect((await screen.findByRole('alert')).textContent).toContain('cannot go under itself');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(row('Harbour').getAttribute('aria-level')).toBe('2');
  });
});

describe('deleting a unit', () => {
  it('asks first, then takes it out of the tree and moves focus to the unit above', async () => {
    answer({ kind: 'done', unit: null });
    const { user } = show(UNITS, { unit: MILL });
    await waitFor(() => expect(names()).toContain('Mill'));
    await user.click(button('Delete'));
    expect(changeUnitAction).not.toHaveBeenCalled();
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete unit' }),
    );
    await waitFor(() => expect(names()).toEqual(['North', 'Harbour', 'South']));
    await waitFor(() => expect(document.activeElement).toBe(row('North')));
  });

  it('only tells, and offers no delete, when it already knows what is in the way', async () => {
    const { user } = show(UNITS, { unit: NORTH });
    await user.click(button('Delete'));
    const dialog = within(screen.getByRole('alertdialog'));
    expect(dialog.getByText('North cannot be deleted yet')).toBeTruthy();
    expect(dialog.getByText('This unit still has 2 units under it. Move or remove them first.'));
    expect(dialog.queryByRole('button', { name: 'Delete unit' })).toBeNull();
    await user.click(dialog.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(changeUnitAction).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button('Delete'));
  });

  it('reads the card again on Reload, and asks once nothing is in the way', async () => {
    const { user, api } = show(UNITS, { unit: NORTH });
    await user.click(button('Delete'));
    const dialog = within(screen.getByRole('alertdialog'));
    api.units = [{ ...NORTH, childCount: 0 }];
    await user.click(dialog.getByRole('button', { name: 'Reload' }));
    expect(navigation.refresh).toHaveBeenCalledTimes(1);
    expect(dialog.getByText('Delete North?')).toBeTruthy();
    expect(dialog.getByRole('button', { name: 'Delete unit' })).toBeTruthy();
    // A second press of Enter must not land on the button that deletes.
    expect(document.activeElement).toBe(dialog.getByRole('button', { name: 'Cancel' }));
    expect(changeUnitAction).not.toHaveBeenCalled();
  });

  it('names a manager in the way before asking, when the card lists one', async () => {
    const { user } = show(UNITS, { unit: SOUTH, managers: [aHolder()] });
    await user.click(button('Delete'));
    const dialog = within(screen.getByRole('alertdialog'));
    expect(dialog.getByText(/still has someone who manages it.*on the Roles page/)).toBeTruthy();
    expect(dialog.queryByRole('button', { name: 'Delete unit' })).toBeNull();
  });

  it('stops offering to delete once the API says the unit is in use', async () => {
    const inUse = { ...NOTHING, roles: true };
    answer({ kind: 'refused', refusal: { reason: 'in_use', inUse } });
    const { user } = show(UNITS, { unit: SOUTH });
    await user.click(button('Delete'));
    const dialog = screen.getByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete unit' }));
    expect((await screen.findByRole('alert')).textContent).toContain('someone who manages it');
    expect(within(dialog).queryByRole('button', { name: 'Delete unit' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeTruthy();
    expect(dialog.textContent?.match(/This unit still has/g)).toHaveLength(1);
    expect(names()).toEqual(['North', 'South']);
  });

  it('offers to delete again on Reload after a refusal, once the card says nothing is in the way', async () => {
    const inUse = { ...NOTHING, people: 2 };
    answer({ kind: 'refused', refusal: { reason: 'in_use', inUse } });
    const { user, api } = show(UNITS, { unit: SOUTH });
    await user.click(button('Delete'));
    const dialog = within(screen.getByRole('alertdialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete unit' }));
    await screen.findByRole('alert');
    // The refusal makes the server read the card again, so it now has the new count.
    api.units = [{ ...SOUTH, memberCount: 2 }];
    act(() => navigation.refresh());
    api.units = [SOUTH];
    await user.click(dialog.getByRole('button', { name: 'Reload' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(dialog.getByRole('button', { name: 'Delete unit' })).toBeTruthy();
  });

  it.each([
    ['a course', { rules: true }, /courses assigned to it.*under "Assigned to"/],
    ['a learning path', { paths: true }, /learning paths assigned to it.*under "Assigned to"/],
    ['a sign-in group', { mappings: true }, /sign-in groups that.*under "Groups to roles"/],
    ['something unknown', { other: true }, /this page cannot name still uses this unit/],
  ])('names %s in the way, and does not ask to try again', async (_what, held, words) => {
    answer({ kind: 'refused', refusal: { reason: 'in_use', inUse: { ...NOTHING, ...held } } });
    const { user } = show(UNITS, { unit: SOUTH });
    await user.click(button('Delete'));
    const dialog = within(screen.getByRole('alertdialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete unit' }));
    const said = (await screen.findByRole('alert')).textContent;
    expect(said).toMatch(words);
    expect(said).not.toContain('Try again');
    expect(dialog.queryByRole('button', { name: 'Delete unit' })).toBeNull();
    expect(dialog.getByText('South cannot be deleted yet')).toBeTruthy();
    expect(dialog.queryByText(/This cannot be undone/)).toBeNull();
  });

  it('still offers to try again after an answer that may change', async () => {
    answer({ kind: 'refused', refusal: { reason: 'conflict' } });
    const { user } = show(UNITS, { unit: SOUTH });
    await user.click(button('Delete'));
    const dialog = within(screen.getByRole('alertdialog'));
    await user.click(dialog.getByRole('button', { name: 'Delete unit' }));
    await screen.findByRole('alert');
    expect(dialog.getByRole('button', { name: 'Delete unit' })).toBeTruthy();
    expect(dialog.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });
});

describe('adding a unit', () => {
  it('adds it under the chosen unit and opens its card', async () => {
    const added = aChild(SOUTH, { name: 'Quay' });
    answer({ kind: 'done', unit: added });
    const { user, api } = show(UNITS, { unit: SOUTH });
    await user.click(button('Add under it'));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Quay');
    await user.click(screen.getByRole('radio', { name: 'Team' }));
    api.units.push(added);
    await user.click(button('Add'));
    expect(changeUnitAction).toHaveBeenCalledWith({
      kind: 'create',
      name: 'Quay',
      unitKind: 'team',
      parentId: SOUTH.id,
    });
    await waitFor(() => expect(names()).toEqual(['North', 'South', 'Quay']));
    expect(await screen.findByRole('region', { name: 'Quay' })).toBeTruthy();
  });

  it('offers no division under a team', async () => {
    const team = aUnit({ name: 'Quay team', kind: 'team' });
    const { user } = show([team], { unit: team });
    await user.click(button('Add under it'));
    expect(isOff(screen.getByRole('radio', { name: /Division/ }))).toBe(true);
  });
});

it('offers no rename, move or delete on a unit a sync keeps', () => {
  const synced = aUnit({ name: 'Synced', source: 'scim' });
  show([synced], { unit: synced });
  expect(screen.getByText(/kept by your identity provider/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Rename|Move|Delete/ })).toBeNull();
  expect(button('Add under it')).toBeTruthy();
});
