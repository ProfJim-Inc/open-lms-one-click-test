import { describe, expect, it } from 'vitest';
import { applyChange, type Change } from '../changes';
import { FIRST_DRAFT, type Draft, type DraftItem } from '../draft';
import { clashesOf, idsOfArrived, redo } from '../merge';

const item = (key: string, more: Partial<DraftItem> = {}): DraftItem => ({
  key,
  id: key.startsWith('new-') ? null : key,
  title: `Item ${key}`,
  description: null,
  content: { kind: 'link', url: `https://learn.example.org/${key}`, completionRule: 'on_confirm' },
  started: false,
  ...more,
});
const PACKAGE = { content: { kind: 'scorm' } } as const;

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
const titles = (draft: Draft): string[] =>
  draft.flatMap(({ title, items }) => [title, ...items.map((one) => one.title)]);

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

describe('doing it again on what someone else saved in between', () => {
  const home = { key: 'm1', title: 'Module m1' };
  const theirs = (...changes: Change[]): Draft => changes.reduce(applyChange, STORED);
  const again = (stored: Draft, log: readonly Change[]): Draft =>
    redo({ base: STORED, stored }, log).draft;

  it('keeps what they added, renamed and moved, and what was done here', () => {
    const stored = theirs(
      { do: 'add_item', home, item: item('d', PACKAGE) },
      rename('m2', 'Theirs'),
      move('b', 'm2', 0),
    );
    const mine = again(stored, [
      rename('m1', 'Mine'),
      { do: 'add_item', home, item: item('new-1') },
      removeItem('c'),
    ]);
    expect(shape(mine)).toBe('m1: a d new-1 | m2: b');
    expect(mine.map(({ title }) => title)).toEqual(['Mine', 'Theirs']);
  });

  it('lets this side win where both changed one thing', () => {
    const mine = again(theirs(rename('m1', 'Theirs')), [
      rename('m1', 'Mine'),
      { do: 'change_item', home, item: item('a', { title: 'Mine too' }) },
    ]);
    expect(titles(mine)).toEqual(['Mine', 'Mine too', 'Item b', 'Module m2', 'Item c']);
  });

  it('never removes a package they put into a module that is removed here', () => {
    const stored = theirs({ do: 'add_item', home, item: item('d', PACKAGE) });
    expect(shape(again(stored, [remove('m1', item('a'), item('b'))]))).toBe('m1: d | m2: c');
  });

  it('leaves what was removed here when they changed it, or when it is a package', () => {
    const stored = theirs(
      { do: 'change_item', home, item: item('a', { title: 'Theirs' }) },
      { do: 'add_item', home, item: item('d', PACKAGE) },
    );
    const mine = again(stored, [removeItem('a'), removeItem('b'), removeItem('d', PACKAGE)]);
    expect(shape(mine)).toBe('m1: a d | m2: c');
  });

  it('brings back what was changed here and removed there, as something new', () => {
    const [back] = again(theirs(remove('m1', item('a'), item('b'))), [
      { do: 'change_item', home, item: item('a', { title: 'Still here', started: true }) },
    ]).slice(-1);
    expect(back).toMatchObject({ id: null, title: 'Module m1' });
    expect(back?.items).toMatchObject([{ id: null, title: 'Still here', started: false }]);
  });

  it('does not bring back a package they removed: its files are gone', () => {
    const stored = theirs(removeItem('a'));
    const mine = again(stored, [{ do: 'change_item', home, item: item('a', PACKAGE) }]);
    expect(shape(mine)).toBe('m1: b | m2: c');
  });

  it('puts an item added to a course that was empty into a module of its own', () => {
    const first = { key: 'new-1', title: 'Untitled' };
    const mine = again(STORED, [{ do: 'add_item', home: first, item: item('new-2') }]);
    expect(shape(mine)).toBe('m1: a b | m2: c | new-1: new-2');
    expect(shape(again(FIRST_DRAFT, []))).toBe('new-1: ');
  });

  it('takes over what they changed about a thing that was changed otherwise here', () => {
    const page = { kind: 'link', url: 'https://learn.example.org/new', completionRule: 'on_open' };
    const content = page as DraftItem['content'];
    const stored = theirs({ do: 'change_item', home, item: item('a', { content }) });
    const log: Change[] = [{ do: 'change_item', home, item: item('a', { title: 'Mine' }) }];
    const sides = { base: STORED, stored };
    const { draft, log: done } = redo(sides, log);
    expect(draft[0]?.items[0]).toMatchObject({ title: 'Mine', content });
    // The next time, the new address is not something that was changed here.
    expect(done).toMatchObject([{ item: { title: 'Mine', content } }]);
    expect(clashesOf(sides, draft, draft)).toEqual({ shown: [], gone: [] });
  });

  it('names what both changed, and what was removed there and kept here', () => {
    const stored = theirs(
      rename('m1', 'Theirs'),
      { do: 'change_item', home, item: item('a', { title: 'Theirs' }) },
      removeItem('c'),
    );
    const sides = { base: STORED, stored };
    const { draft } = redo(sides, [
      rename('m1', 'Mine'),
      { do: 'change_item', home, item: item('a', { title: 'Mine too' }) },
      { do: 'change_item', home: { key: 'm2', title: 'M' }, item: item('c', { title: 'Kept' }) },
    ]);
    expect(clashesOf(sides, draft, draft)).toEqual({
      shown: ['Mine', 'Mine too', 'Kept'],
      gone: [],
    });
  });

  it('names what was typed here in something they removed', () => {
    const sides = { base: STORED, stored: theirs(remove('m2', item('c'))) };
    const log = [rename('m2', 'Mine')];
    const mine = log.reduce<Draft>(applyChange, STORED);
    const { draft } = redo(sides, log);
    expect(clashesOf(sides, mine, draft)).toEqual({ shown: [], gone: ['Mine'] });
  });
});

describe('a save that was not answered and arrived before theirs', () => {
  it('is known by what it added, also when they renamed that since', () => {
    const sent: Draft = [
      module('m1', item('a'), item('b'), item('new-2')),
      module('new-1', item('new-3')),
    ];
    const like = (key: string, id: string, title: string) => ({ ...item(key), key: id, id, title });
    const stored: Draft = [
      module('m1', item('a'), item('b'), like('new-2', 'x', 'Renamed by them')),
      { ...module('m9', like('new-3', 'y', 'Item new-3')), title: 'Theirs' },
    ];
    expect([...idsOfArrived([sent], { base: STORED, stored })]).toEqual([
      ['new-3', 'y'],
      ['new-2', 'x'],
      ['new-1', 'm9'],
    ]);
    expect(idsOfArrived([sent], { base: STORED, stored: STORED }).size).toBe(0);
  });

  it('puts back what was typed here on the one that is there, and adds no second', () => {
    const home = { key: 'm1', title: 'Module m1' };
    const theirs = { ...item('x'), title: 'Theirs' };
    const sides = { base: STORED, stored: [module('m1', item('a'), item('b'), theirs)] };
    const mine = { ...item('x'), title: 'Mine' };
    const { draft } = redo(sides, [{ do: 'add_item', home, item: mine }]);
    expect(titles(draft)).toEqual(['Module m1', 'Item a', 'Item b', 'Mine']);
    expect(clashesOf(sides, draft, draft).shown).toEqual(['Mine']);
  });
});
