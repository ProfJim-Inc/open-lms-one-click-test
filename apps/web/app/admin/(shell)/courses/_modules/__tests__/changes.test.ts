import { MAX_COURSE_ITEMS, MAX_COURSE_MODULES, MAX_MODULE_ITEMS } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { applyChange, canAddModule, isCourseFull, logged, placeOf, type Change } from '../changes';
import { emptyModule, type Draft, type DraftItem } from '../draft';

const item = (key: string, more: Partial<DraftItem> = {}): DraftItem => ({
  key,
  id: key.startsWith('new-') ? null : key,
  title: `Item ${key}`,
  description: null,
  content: { kind: 'link', url: `https://learn.example.org/${key}`, completionRule: 'on_confirm' },
  started: false,
  ...more,
});

const module = (key: string, ...items: DraftItem[]) => ({
  key,
  id: key.startsWith('new-') ? null : key,
  title: `Module ${key}`,
  items,
});

const STORED: Draft = [module('m1', item('a'), item('b')), module('m2', item('c'))];

/** "m1: a b | m2: c", which is easier to compare than the whole list. */
const shape = (draft: Draft): string =>
  draft.map(({ key, items }) => `${key}: ${items.map((one) => one.key).join(' ')}`).join(' | ');
const after = (...changes: Change[]): string => shape(changes.reduce(applyChange, STORED));

const move = (key: string, moduleKey: string, index: number): Change => ({
  do: 'move_item',
  key,
  place: { moduleKey, index },
});
const rename = (key: string, title: string): Change => ({ do: 'rename_module', key, title });
const remove = (key: string, ...holding: DraftItem[]): Change => ({
  do: 'remove_module',
  key,
  holding,
});
const removeItem = (key: string, more?: Partial<DraftItem>): Change => ({
  do: 'remove_item',
  item: item(key, more),
});

describe('changing the list', () => {
  it.each<[string, Change, string]>([
    ['an item up', move('b', 'm1', 0), 'm1: b a | m2: c'],
    ['an item to the end of its module', move('a', 'm1', 1), 'm1: b a | m2: c'],
    ['an item to another module', move('a', 'm2', 1), 'm1: b | m2: c a'],
    ['a module up', { do: 'move_module', key: 'm2', index: 0 }, 'm2: c | m1: a b'],
  ])('moves %s', (_, change, expected) => {
    expect(after(change)).toBe(expected);
  });

  it('removes an item, and a module with its items', () => {
    expect(after(removeItem('a'))).toBe('m1: b | m2: c');
    expect(after(remove('m1', item('a'), item('b')))).toBe('m2: c');
  });

  it('renames a module and leaves its items', () => {
    const renamed = applyChange(STORED, rename('m1', 'The basics'));
    expect(renamed[0]).toMatchObject({ title: 'The basics', items: STORED[0]?.items });
  });

  it('adds a module, and an item at the end of one', () => {
    const added = emptyModule('new-1');
    const home = { key: added.key, title: added.title };
    expect(
      after({ do: 'add_module', module: added }, { do: 'add_item', home, item: item('new-2') }),
    ).toBe('m1: a b | m2: c | new-1: new-2');
  });

  it('changes nothing for something that is not there', () => {
    expect(after(move('gone', 'm1', 0), move('a', 'gone', 0), remove('gone'))).toBe(shape(STORED));
  });

  it('takes no more than a course and a module may hold', () => {
    const many = (count: number, at: number) =>
      module(`m${at}`, ...Array.from({ length: count }, (_, index) => item(`${at}-${index}`)));
    const full: Draft = [many(MAX_MODULE_ITEMS, 1), many(1, 2)];
    expect(applyChange(full, move('2-0', 'm1', 0))).toBe(full);
    expect(isCourseFull(full)).toBe(false);
    expect(isCourseFull([many(MAX_COURSE_ITEMS / 2, 1), many(MAX_COURSE_ITEMS / 2, 2)])).toBe(true);
    const modules = Array.from({ length: MAX_COURSE_MODULES }, (_, index) => module(`m${index}`));
    expect(canAddModule(modules.slice(1))).toBe(true);
    expect(canAddModule(modules)).toBe(false);
  });

  it('says where an item is', () => {
    expect(placeOf(STORED, 'b')).toEqual({ moduleKey: 'm1', index: 1 });
    expect(placeOf(STORED, 'gone')).toBeNull();
  });
});

describe('what was done', () => {
  it('counts typing one name as one change', () => {
    const log = [rename('m1', 'T'), rename('m1', 'Th'), rename('m2', 'P'), rename('m1', 'The')];
    expect(log.reduce(logged, [] as readonly Change[])).toEqual([
      rename('m1', 'Th'),
      rename('m2', 'P'),
      rename('m1', 'The'),
    ]);
  });
});
