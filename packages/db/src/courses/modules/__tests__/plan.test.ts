import { describe, expect, it } from 'vitest';
import { countsOf, isUnchanged, planModules, type ModulePlan } from '../plan.js';
import {
  type IncomingItem,
  type IncomingModule,
  type StoredItem,
  type StoredModule,
} from '../values.js';

const page = (id: string | undefined, title = 'Page'): IncomingItem => ({
  id,
  kind: 'link',
  title,
  description: null,
  contentUrl: 'https://example.test/page',
  completionRule: 'on_confirm',
  completionPercent: null,
  durationSeconds: null,
  launchTargetId: null,
});

const kept = (id: string): StoredItem => ({ ...page(id), id });

const stored: StoredModule[] = [
  { id: 'm1', title: 'Basics', items: [kept('a'), kept('b')] },
  { id: 'm2', title: 'Practice', items: [kept('c')] },
];

const asSent = (modules: StoredModule[]): IncomingModule[] =>
  modules.map((module) => ({ ...module, items: module.items.map((item) => ({ ...item })) }));

function ids(): () => string {
  let next = 0;
  return () => `new-${(next += 1)}`;
}

function planned(incoming: IncomingModule[], from = stored): ModulePlan {
  const result = planModules(from, incoming, ids());
  if (!('modules' in result)) {
    throw new Error(`unknown: ${result.unknown.join(', ')}`);
  }
  return result;
}

describe('planning a change of modules', () => {
  it('changes nothing when the same list is sent again', () => {
    const plan = planned(asSent(stored));
    expect(isUnchanged(plan)).toBe(true);
    expect(countsOf(plan)).toEqual({
      modulesAdded: 0,
      modulesChanged: 0,
      modulesRemoved: 0,
      itemsAdded: 0,
      itemsChanged: 0,
      itemsRemoved: 0,
    });
  });

  it('gives a module without an id a new one, at its place in the list', () => {
    const plan = planned([...asSent(stored), { title: 'More', items: [] }]);
    expect(plan.modules.added).toEqual([{ id: 'new-1', title: 'More', position: 2 }]);
    expect(isUnchanged(plan)).toBe(false);
  });

  it('puts a new item under its new module', () => {
    const plan = planned([{ title: 'Only', items: [page(undefined)] }], []);
    expect(plan.modules.added).toEqual([{ id: 'new-1', title: 'Only', position: 0 }]);
    expect(plan.items.added).toMatchObject([{ id: 'new-2', moduleId: 'new-1', position: 0 }]);
  });

  it('keeps the id of a module whose title changes', () => {
    const [first, second] = asSent(stored);
    const plan = planned([{ ...first, title: 'Foundations' }, second]);
    expect(plan.modules.changed).toEqual([{ id: 'm1', title: 'Foundations', position: 0 }]);
    expect(plan.modules.added).toEqual([]);
  });

  it('moves the modules that change place, and only those', () => {
    const [first, second] = asSent(stored);
    const plan = planned([second, first, { title: 'Last', items: [] }]);
    expect(plan.modules.changed.map(({ id, position }) => [id, position])).toEqual([
      ['m2', 0],
      ['m1', 1],
    ]);
    expect(plan.items.changed).toEqual([]);
  });

  it('removes a module that is left out, with its items', () => {
    const plan = planned(asSent(stored).slice(0, 1));
    expect(plan.modules.removed).toEqual(['m2']);
    expect(plan.items.removed).toEqual(['c']);
  });

  it('changes an item in place when what it holds changes', () => {
    const [first, second] = asSent(stored);
    const items = [first.items[0], { ...first.items[1], title: 'Renamed' }];
    const plan = planned([{ ...first, items }, second]);
    expect(plan.items.changed).toMatchObject([{ id: 'b', title: 'Renamed', moduleId: 'm1' }]);
  });

  it.each([
    ['contentUrl', 'https://example.test/other'],
    ['completionRule', 'on_open'],
    ['kind', 'assessment'],
    ['durationSeconds', 60],
    ['completionPercent', 80],
  ])('sees a change of %s', (field, value) => {
    const [first, second] = asSent(stored);
    const items = [{ ...first.items[0], [field]: value }, first.items[1]];
    expect(planned([{ ...first, items }, second]).items.changed.map(({ id }) => id)).toEqual(['a']);
  });

  it('moves the items that change place within a module', () => {
    const [first, second] = asSent(stored);
    const plan = planned([{ ...first, items: [...first.items].reverse() }, second]);
    expect(plan.items.changed.map(({ id, position }) => [id, position])).toEqual([
      ['b', 0],
      ['a', 1],
    ]);
  });

  it('moves an item to another module and keeps its id', () => {
    const [first, second] = asSent(stored);
    const plan = planned([
      { ...first, items: [first.items[0]] },
      { ...second, items: [first.items[1], ...second.items] },
    ]);
    expect(
      plan.items.changed.map(({ id, moduleId, position }) => [id, moduleId, position]),
    ).toEqual([
      ['b', 'm2', 0],
      ['c', 'm2', 1],
    ]);
    expect(plan.items.removed).toEqual([]);
  });

  it('keeps an item that moves out of a module that is removed', () => {
    const [first, second] = asSent(stored);
    const plan = planned([{ ...first, items: [...first.items, ...second.items] }]);
    expect(plan.modules.removed).toEqual(['m2']);
    expect(plan.items.removed).toEqual([]);
    expect(plan.items.changed).toMatchObject([{ id: 'c', moduleId: 'm1', position: 2 }]);
  });

  it('removes an item that is left out', () => {
    const [first, second] = asSent(stored);
    const plan = planned([{ ...first, items: [first.items[1]] }, second]);
    expect(plan.items.removed).toEqual(['a']);
    expect(plan.items.changed.map(({ id, position }) => [id, position])).toEqual([['b', 0]]);
  });

  it('counts what was added, changed and removed', () => {
    const [first] = asSent(stored);
    const plan = planned([
      { title: 'New', items: [page(undefined), page(undefined)] },
      { ...first, items: [first.items[0]] },
    ]);
    expect(countsOf(plan)).toEqual({
      modulesAdded: 1,
      modulesChanged: 1,
      modulesRemoved: 1,
      itemsAdded: 2,
      itemsChanged: 0,
      itemsRemoved: 2,
    });
  });
});

describe('an id the course does not have', () => {
  const unknownIn = (incoming: IncomingModule[]) => {
    const result = planModules(stored, incoming, ids());
    return 'unknown' in result ? result.unknown : [];
  };

  it.each([
    ['a module', [{ id: 'mx', title: 'Gone', items: [] }], ['mx']],
    ['an item', [{ id: 'm1', title: 'Basics', items: [page('zz')] }], ['zz']],
    [
      'a module sent twice',
      [
        { id: 'm1', title: 'Basics', items: [] },
        { id: 'm1', title: 'Basics', items: [] },
      ],
      ['m1'],
    ],
    ['an item sent twice', [{ id: 'm1', title: 'Basics', items: [page('a'), page('a')] }], ['a']],
  ])('is refused for %s, and nothing is planned', (_, incoming, unknown) => {
    expect(unknownIn(incoming)).toEqual(unknown);
  });
});
