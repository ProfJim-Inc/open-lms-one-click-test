// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Row } from '../rows';
import { commandFor } from '../tree-keys';

const unit = (
  key: string,
  level: number,
  expanded: boolean | null,
  parentKey: string | null = null,
): Row => ({
  key,
  kind: 'unit',
  id: key,
  level,
  parentKey,
  expanded,
  posinset: 1,
  setsize: 1,
});
// north (open) > harbour (closed, has units), mill; south; show more at the top
const ROWS: Row[] = [
  unit('north', 1, true),
  unit('harbour', 2, false, 'north'),
  unit('mill', 2, null, 'north'),
  unit('south', 1, null),
  { key: 'more:top', kind: 'more', group: 'top', level: 1, parentKey: null },
];
const failed: Row = {
  key: 'status:harbour',
  kind: 'failed',
  group: 'harbour',
  level: 3,
  parentKey: 'harbour',
};

describe('the keys of the tree', () => {
  it.each([
    ['ArrowDown', 'north', { kind: 'focus', key: 'harbour' }],
    ['ArrowDown', 'more:top', null],
    ['ArrowUp', 'harbour', { kind: 'focus', key: 'north' }],
    ['ArrowUp', 'north', null],
    ['Home', 'south', { kind: 'focus', key: 'north' }],
    ['End', 'north', { kind: 'focus', key: 'more:top' }],
  ])('%s on %s moves focus', (key, from, expected) => {
    expect(commandFor(ROWS, from, key)).toEqual(expected);
  });

  it('opens a closed unit with Right', () => {
    expect(commandFor(ROWS, 'harbour', 'ArrowRight')).toEqual({ kind: 'expand', id: 'harbour' });
  });

  it('moves into an open unit with Right', () => {
    expect(commandFor(ROWS, 'north', 'ArrowRight')).toEqual({ kind: 'focus', key: 'harbour' });
  });

  it('does nothing with Right on a unit with nothing under it', () => {
    expect(commandFor(ROWS, 'mill', 'ArrowRight')).toBeNull();
  });

  it('closes an open unit with Left', () => {
    expect(commandFor(ROWS, 'north', 'ArrowLeft')).toEqual({ kind: 'collapse', id: 'north' });
  });

  it('moves to the parent with Left from a closed unit or a group row', () => {
    expect(commandFor(ROWS, 'mill', 'ArrowLeft')).toEqual({ kind: 'focus', key: 'north' });
    expect(commandFor([...ROWS, failed], 'status:harbour', 'ArrowLeft')).toEqual({
      kind: 'focus',
      key: 'harbour',
    });
  });

  it('does nothing with Left at the top on a closed unit', () => {
    expect(commandFor(ROWS, 'south', 'ArrowLeft')).toBeNull();
  });

  it.each(['Enter', ' '])('chooses a unit with %j', (key) => {
    expect(commandFor(ROWS, 'mill', key)).toEqual({ kind: 'select', id: 'mill' });
  });

  it('loads the next page from a "show more" row', () => {
    expect(commandFor(ROWS, 'more:top', 'Enter')).toEqual({ kind: 'more', group: 'top' });
  });

  it('tries a failed group again', () => {
    expect(commandFor([...ROWS, failed], 'status:harbour', ' ')).toEqual({
      kind: 'retry',
      group: 'harbour',
    });
  });

  it('leaves every other key to the browser', () => {
    expect(commandFor(ROWS, 'north', 'Tab')).toBeNull();
    expect(commandFor(ROWS, 'gone', 'Tab')).toBeNull();
    expect(commandFor(ROWS, 'north', 'constructor')).toBeNull();
  });

  it('starts again at the first row when the focused one is gone', () => {
    expect(commandFor(ROWS, 'gone', 'ArrowDown')).toEqual({ kind: 'focus', key: 'north' });
  });
});
