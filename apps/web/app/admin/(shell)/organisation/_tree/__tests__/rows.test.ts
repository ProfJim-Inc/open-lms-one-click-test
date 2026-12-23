// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { aChild, aUnit } from '../../../../../../test/org-units';
import { rowsOf, type Row } from '../rows';
import { emptyTree, treeReducer, TOP, type TreeAction, type TreeState } from '../tree-state';

const NORTH = aUnit({ name: 'North', childCount: 2 });
const SOUTH = aUnit({ name: 'South' });
const HARBOUR = aChild(NORTH, { name: 'Harbour', childCount: 1 });
const MILL = aChild(NORTH, { name: 'Mill' });

const apply = (...actions: TreeAction[]): TreeState => actions.reduce(treeReducer, emptyTree());
const top = (next: string | null = null): TreeAction => ({
  type: 'loaded',
  group: TOP,
  units: [NORTH, SOUTH],
  next,
  more: false,
});
const north: TreeAction = {
  type: 'loaded',
  group: NORTH.id,
  units: [HARBOUR, MILL],
  next: null,
  more: false,
};
const summary = (rows: Row[]) => rows.map((row) => [row.key, row.level, row.kind]);

describe('the rows the tree draws', () => {
  it('draws nothing but a loading row before the top has loaded', () => {
    expect(summary(rowsOf(apply({ type: 'loading', group: TOP })))).toEqual([
      [`status:${TOP}`, 1, 'loading'],
    ]);
  });

  it('draws the top units at level 1, closed', () => {
    const rows = rowsOf(apply(top()));
    expect(summary(rows)).toEqual([
      [NORTH.id, 1, 'unit'],
      [SOUTH.id, 1, 'unit'],
    ]);
    expect(rows[0]).toMatchObject({ expanded: false, posinset: 1, setsize: 2 });
    expect(rows[1]).toMatchObject({ expanded: null });
  });

  it('draws the units of an open unit below it, one level down, sized by its count', () => {
    const rows = rowsOf(apply(top(), north, { type: 'expand', id: NORTH.id }));
    expect(summary(rows)).toEqual([
      [NORTH.id, 1, 'unit'],
      [HARBOUR.id, 2, 'unit'],
      [MILL.id, 2, 'unit'],
      [SOUTH.id, 1, 'unit'],
    ]);
    expect(rows[2]).toMatchObject({ posinset: 2, setsize: 2, parentKey: NORTH.id });
  });

  it('draws a loading row inside a unit that is opening', () => {
    const rows = rowsOf(
      apply(top(), { type: 'expand', id: NORTH.id }, { type: 'loading', group: NORTH.id }),
    );
    expect(summary(rows)[1]).toEqual([`status:${NORTH.id}`, 2, 'loading']);
  });

  it('draws a failed row with a way to try again', () => {
    const rows = rowsOf(
      apply(top(), { type: 'expand', id: NORTH.id }, { type: 'failed', group: NORTH.id }),
    );
    expect(summary(rows)[1]).toEqual([`status:${NORTH.id}`, 2, 'failed']);
  });

  it('ends a group that has more pages with a "show more" row, not counted in its size', () => {
    const rows = rowsOf(apply(top('n2')));
    expect(summary(rows)[2]).toEqual([`more:${TOP}`, 1, 'more']);
    expect(rows[0]).toMatchObject({ setsize: -1 });
  });

  it('has no "show more" row while the next page is loading', () => {
    const rows = rowsOf(apply(top('n2'), { type: 'loading', group: TOP }));
    expect(summary(rows)[2]).toEqual([`status:${TOP}`, 1, 'loading']);
  });

  it('says a unit with nothing loaded under it yet can still be opened, from its count', () => {
    expect(rowsOf(apply(top()))[0]).toMatchObject({ expanded: false });
  });

  it('opens a unit that holds units though its own count is older and says none', () => {
    const dock = aChild(SOUTH, { name: 'Dock' });
    const rows = rowsOf(
      apply(top(), { type: 'pin', group: SOUTH.id, unit: dock }, { type: 'expand', id: SOUTH.id }),
    );
    expect(summary(rows)[2]).toEqual([dock.id, 2, 'unit']);
  });

  it('never numbers a unit past the size of its group', () => {
    const third = aChild(NORTH, { name: 'Quay' });
    const rows = rowsOf(
      apply(top(), { ...north, units: [HARBOUR, MILL, third] } as TreeAction, {
        type: 'expand',
        id: NORTH.id,
      }),
    );
    expect(rows[3]).toMatchObject({ posinset: 3, setsize: 3 });
  });
});
