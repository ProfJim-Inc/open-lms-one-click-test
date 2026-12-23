// @vitest-environment node
import type { OrgUnit } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { aChild, aUnit } from '../../../../../../test/org-units';
import { emptyTree, groupOf, itemsOf, treeReducer, TOP, type TreeState } from '../tree-state';

const NORTH = aUnit({ name: 'North', childCount: 2 });
const SOUTH = aUnit({ name: 'South' });
const HARBOUR = aChild(NORTH, { name: 'Harbour' });
const MILL = aChild(NORTH, { name: 'Mill' });

const loaded = (
  state: TreeState,
  group: string,
  units = [NORTH, SOUTH],
  next: string | null = null,
) => treeReducer(state, { type: 'loaded', group, units, next, more: false });
const withTop = (): TreeState => loaded(emptyTree(), TOP);
const withNorthOpen = (): TreeState =>
  treeReducer(loaded(withTop(), NORTH.id, [HARBOUR, MILL]), { type: 'expand', id: NORTH.id });

describe('the tree state: loading groups', () => {
  it('starts with nothing loaded', () => {
    expect(groupOf(emptyTree(), TOP).status).toBe('idle');
  });

  it('marks a group as loading, keeping what it already holds', () => {
    const state = treeReducer(withTop(), { type: 'loading', group: TOP });
    expect([groupOf(state, TOP).status, itemsOf(state, TOP)]).toEqual([
      'loading',
      [NORTH.id, SOUTH.id],
    ]);
  });

  it('holds the units of a page and the cursor of the next', () => {
    const state = loaded(emptyTree(), TOP, [NORTH], 'n2');
    expect(groupOf(state, TOP)).toMatchObject({ status: 'loaded', ids: [NORTH.id], next: 'n2' });
    expect(state.units[NORTH.id]).toEqual(NORTH);
  });

  it('adds a further page after the first, once each', () => {
    const first = loaded(emptyTree(), TOP, [NORTH], 'n2');
    const state = treeReducer(first, {
      type: 'loaded',
      group: TOP,
      units: [NORTH, SOUTH],
      next: null,
      more: true,
    });
    expect(itemsOf(state, TOP)).toEqual([NORTH.id, SOUTH.id]);
  });

  it('starts again from the first page when it is loaded afresh', () => {
    const state = treeReducer(withTop(), {
      type: 'loaded',
      group: TOP,
      units: [SOUTH],
      next: null,
      more: false,
    });
    expect(itemsOf(state, TOP)).toEqual([SOUTH.id]);
  });

  it('keeps what it holds when a page fails, and says so', () => {
    const state = treeReducer(withTop(), { type: 'failed', group: TOP });
    expect([groupOf(state, TOP).status, itemsOf(state, TOP)]).toEqual([
      'failed',
      [NORTH.id, SOUTH.id],
    ]);
  });

  it('shows a pinned unit after the loaded ones, until a page brings it', () => {
    const pinned = treeReducer(loaded(emptyTree(), TOP, [NORTH], 'n2'), {
      type: 'pin',
      group: TOP,
      unit: SOUTH,
    });
    expect(itemsOf(pinned, TOP)).toEqual([NORTH.id, SOUTH.id]);
    const state = treeReducer(pinned, {
      type: 'loaded',
      group: TOP,
      units: [SOUTH],
      next: null,
      more: true,
    });
    expect([groupOf(state, TOP).pinned, itemsOf(state, TOP)]).toEqual([[], [NORTH.id, SOUTH.id]]);
  });

  it('does not pin a unit already on a loaded page', () => {
    const state = treeReducer(withTop(), { type: 'pin', group: TOP, unit: NORTH });
    expect(itemsOf(state, TOP)).toEqual([NORTH.id, SOUTH.id]);
  });
});

describe('the tree state: opening, closing and focus', () => {
  it('opens and closes a unit', () => {
    const open = treeReducer(withTop(), { type: 'expand', id: NORTH.id });
    expect(open.expanded).toEqual([NORTH.id]);
    expect(treeReducer(open, { type: 'collapse', id: NORTH.id }).expanded).toEqual([]);
  });

  it('opens a unit once however often it is asked', () => {
    const twice = treeReducer(treeReducer(withTop(), { type: 'expand', id: NORTH.id }), {
      type: 'expand',
      id: NORTH.id,
    });
    expect(twice.expanded).toEqual([NORTH.id]);
  });

  it('moves focus to a unit it closes, so focus never sits on a hidden row', () => {
    const focused = treeReducer(withNorthOpen(), { type: 'focus', key: HARBOUR.id });
    expect(treeReducer(focused, { type: 'collapse', id: NORTH.id }).focused).toBe(NORTH.id);
  });

  it('remembers the focused row', () => {
    expect(treeReducer(withTop(), { type: 'focus', key: SOUTH.id }).focused).toBe(SOUTH.id);
  });
});

describe('the tree state: changes made on this page', () => {
  it('shows a new name', () => {
    const renamed = { ...HARBOUR, name: 'Harbour north' };
    expect(
      treeReducer(withNorthOpen(), { type: 'saved', unit: renamed }).units[HARBOUR.id]?.name,
    ).toBe('Harbour north');
  });

  it('puts a renamed unit where its new name belongs', () => {
    const renamed = { ...HARBOUR, name: 'Quay' };
    const state = treeReducer(withNorthOpen(), { type: 'saved', unit: renamed });
    expect(itemsOf(state, NORTH.id)).toEqual([MILL.id, HARBOUR.id]);
  });

  it('orders a renamed unit whatever the case of its name', () => {
    const renamed = { ...MILL, name: 'anchor' };
    const state = treeReducer(withNorthOpen(), { type: 'saved', unit: renamed });
    expect(itemsOf(state, NORTH.id)).toEqual([MILL.id, HARBOUR.id]);
  });

  it('leaves a unit where the API listed it when only its people changed', () => {
    const asListed = loaded(withTop(), NORTH.id, [MILL, HARBOUR]);
    const state = treeReducer(asListed, { type: 'saved', unit: { ...MILL, memberCount: 7 } });
    expect(itemsOf(state, NORTH.id)).toEqual([MILL.id, HARBOUR.id]);
    expect(state.units[MILL.id]?.memberCount).toBe(7);
  });

  it('leaves a unit that is shown last where it is when only its people changed', () => {
    const EAST = aUnit({ name: 'East' });
    const shownLast = treeReducer(loaded(emptyTree(), TOP, [NORTH, SOUTH], 'n2'), {
      type: 'pin',
      group: TOP,
      unit: EAST,
    });
    const state = treeReducer(shownLast, { type: 'saved', unit: { ...EAST, memberCount: 2 } });
    expect([groupOf(state, TOP).ids, groupOf(state, TOP).pinned]).toEqual([
      [NORTH.id, SOUTH.id],
      [EAST.id],
    ]);
  });

  it('keeps a renamed unit at the end when it belongs on a page not loaded yet', () => {
    const renamed = { ...NORTH, name: 'Zed' };
    const state = treeReducer(loaded(emptyTree(), TOP, [NORTH, SOUTH], 'n2'), {
      type: 'saved',
      unit: renamed,
    });
    expect([groupOf(state, TOP).ids, groupOf(state, TOP).pinned]).toEqual([[SOUTH.id], [NORTH.id]]);
  });

  it('shows an added unit under its parent, which now has one more', () => {
    const added = aChild(NORTH, { name: 'Quay' });
    const state = treeReducer(withNorthOpen(), { type: 'added', unit: added });
    expect(itemsOf(state, NORTH.id)).toEqual([HARBOUR.id, MILL.id, added.id]);
    expect(state.units[NORTH.id]?.childCount).toBe(3);
  });

  it('opens the parent of an added unit, so it can be seen', () => {
    const added = aChild(SOUTH, { name: 'Dock' });
    const state = treeReducer(withTop(), { type: 'added', unit: added });
    expect([state.expanded, state.units[SOUTH.id]?.childCount]).toEqual([[SOUTH.id], 1]);
  });

  it('adds a unit at the top to the top group', () => {
    const added = aUnit({ name: 'West' });
    expect(itemsOf(treeReducer(withTop(), { type: 'added', unit: added }), TOP)).toEqual([
      NORTH.id,
      SOUTH.id,
      added.id,
    ]);
  });

  it('moves a unit out of its old group and into its new one, with both counts right', () => {
    const moved = aChild(SOUTH, {
      ...HARBOUR,
      parentId: SOUTH.id,
      path: [{ id: SOUTH.id, name: SOUTH.name }],
    });
    const state = treeReducer(loaded(withNorthOpen(), SOUTH.id, []), {
      type: 'moved',
      unit: moved,
      from: NORTH.id,
    });
    expect([itemsOf(state, NORTH.id), itemsOf(state, SOUTH.id)]).toEqual([[MILL.id], [HARBOUR.id]]);
    expect([state.units[NORTH.id]?.childCount, state.units[SOUTH.id]?.childCount]).toEqual([1, 1]);
  });

  it('moves a unit to the top, where its name belongs', () => {
    const moved = { ...HARBOUR, parentId: null, path: [] };
    const state = treeReducer(withNorthOpen(), { type: 'moved', unit: moved, from: NORTH.id });
    expect(itemsOf(state, TOP)).toEqual([HARBOUR.id, NORTH.id, SOUTH.id]);
  });

  it('puts a moved unit where its name belongs among the units of its new place', () => {
    const quay = aChild(SOUTH, { name: 'Quay' });
    const anchor = aChild(SOUTH, { name: 'Anchor' });
    const moved = { ...MILL, parentId: SOUTH.id, path: [{ id: SOUTH.id, name: SOUTH.name }] };
    const state = treeReducer(loaded(withNorthOpen(), SOUTH.id, [anchor, quay]), {
      type: 'moved',
      unit: moved,
      from: NORTH.id,
    });
    expect(itemsOf(state, SOUTH.id)).toEqual([anchor.id, MILL.id, quay.id]);
  });

  it('takes a deleted unit out, with its group, and moves focus to its parent', () => {
    const focused = treeReducer(withNorthOpen(), { type: 'focus', key: MILL.id });
    const state = treeReducer(focused, { type: 'deleted', id: MILL.id });
    expect([itemsOf(state, NORTH.id), state.units[MILL.id], state.focused]).toEqual([
      [HARBOUR.id],
      undefined,
      NORTH.id,
    ]);
    expect(state.units[NORTH.id]?.childCount).toBe(1);
  });

  it('moves focus to nothing in particular when a deleted unit at the top had it', () => {
    const focused = treeReducer(withTop(), { type: 'focus', key: SOUTH.id });
    expect(treeReducer(focused, { type: 'deleted', id: SOUTH.id }).focused).toBeNull();
  });
});

describe('the tree state: changes someone else made', () => {
  const under = (unit: OrgUnit, parent: OrgUnit): OrgUnit => ({
    ...unit,
    parentId: parent.id,
    path: [...parent.path, { id: parent.id, name: parent.name }],
  });

  it('draws a unit only where it was last seen', () => {
    const state = loaded(withNorthOpen(), SOUTH.id, [under(MILL, SOUTH)]);
    expect([itemsOf(state, NORTH.id), itemsOf(state, SOUTH.id)]).toEqual([[HARBOUR.id], [MILL.id]]);
  });

  it('draws two units that swapped places, neither inside the other twice', () => {
    const top = { ...HARBOUR, parentId: null, path: [] };
    const state = loaded(withNorthOpen(), HARBOUR.id, [under(NORTH, top)]);
    expect([itemsOf(state, TOP), itemsOf(state, HARBOUR.id), itemsOf(state, NORTH.id)]).toEqual([
      [SOUTH.id, HARBOUR.id],
      [NORTH.id],
      [MILL.id],
    ]);
  });

  it('leaves a held unit at the top when what is above it cannot be seen', () => {
    const unseen = aUnit({ name: 'Unseen' });
    const held = under(aUnit({ name: 'Held' }), unseen);
    const state = loaded(loaded(emptyTree(), TOP, [held]), held.id, [
      under(aUnit({ name: 'Below' }), held),
    ]);
    expect(itemsOf(state, TOP)).toEqual([held.id]);
  });

  it('counts the changes made here, not what was only read', () => {
    expect(withNorthOpen().edits).toBe(0);
    expect(treeReducer(withNorthOpen(), { type: 'deleted', id: MILL.id }).edits).toBe(1);
  });
});
