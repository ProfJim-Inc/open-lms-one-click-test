import { describe, expect, it } from 'vitest';
import type { Draft, DraftItem } from '../draft';
import { itemPlace, markOf, moduleIndex, type ModuleSpan } from '../drop';

// Two modules of 100 px with a gap of 20: rows of 20 px from 40 px down.
const span = (key: string, top: number, ...items: string[]): ModuleSpan => ({
  key,
  top,
  bottom: top + 100,
  items: items.map((item, index) => ({
    key: item,
    top: top + 40 + index * 20,
    bottom: top + 60 + index * 20,
  })),
});
const SPANS = [span('m1', 0, 'a', 'b', 'c'), span('m2', 120, 'd')];

describe('where something let go lands', () => {
  it.each([
    ['above the first item', 'c', 30, 'm1', 0],
    ['between two others', 'a', 75, 'm1', 1],
    ['back in its own place', 'b', 70, 'm1', 1],
    ['at the end of its module', 'a', 99, 'm1', 2],
    ['between the modules, so at the top of the next', 'a', 110, 'm2', 0],
    ['in another module', 'a', 175, 'm2', 1],
    ['below everything, so in the last module', 'a', 900, 'm2', 1],
    ['above everything, so in the first module', 'd', -50, 'm1', 0],
  ])('%s', (_, key, y, moduleKey, index) => {
    expect(itemPlace(SPANS, key, y)).toEqual({ moduleKey, index });
  });

  it('counts the other modules above a module', () => {
    expect(moduleIndex(SPANS, 'm1', 60)).toBe(0);
    expect(moduleIndex(SPANS, 'm1', 180)).toBe(1);
    expect(moduleIndex(SPANS, 'm2', 20)).toBe(0);
  });

  it('is nowhere when there is no module', () => {
    expect(itemPlace([], 'a', 10)).toBeNull();
  });
});

describe('what the page shows while something is dragged', () => {
  const module = (key: string, ...items: string[]) => ({
    key,
    id: key,
    title: key,
    items: items.map((item) => ({ key: item }) as DraftItem),
  });
  const draft: Draft = [module('m1', 'a', 'b'), module('m2'), module('m3', 'c')];
  const item = (key: string, moduleKey: string, index: number) =>
    markOf(draft, { of: 'item', key, shift: 0, place: { moduleKey, index } });

  it.each([
    ['a line over the row it comes before', 'c', 'm1', 1, { key: 'b', side: 'before' }],
    ['a line under the last row', 'a', 'm1', 1, { key: 'b', side: 'after' }],
    ['the box of a module with nothing in it', 'a', 'm2', 0, { key: 'm2', side: 'inside' }],
    ['nothing where it already is', 'b', 'm1', 1, null],
  ] as const)('is %s', (_, key, moduleKey, index, mark) => {
    expect(item(key, moduleKey, index)).toEqual(mark);
  });

  it('is a line between modules for a module', () => {
    const at = (index: number) => markOf(draft, { of: 'module', key: 'm1', shift: 0, index });
    expect([at(0), at(1), at(2)]).toEqual([
      null,
      { key: 'm3', side: 'before' },
      { key: 'm3', side: 'after' },
    ]);
  });
});
