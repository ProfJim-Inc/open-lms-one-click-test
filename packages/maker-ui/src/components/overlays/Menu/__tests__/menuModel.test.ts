import { describe, expect, it } from 'vitest';
import { isItem, menuMove, openMove, rovingItems, typeaheadMatch } from '../menuModel';
import type { MenuEntry } from '../Menu.types';

const ENTRIES: readonly MenuEntry[] = [
  { id: 'rename', label: 'Rename' },
  { id: 'resend', label: 'Resend invite', disabled: true },
  { id: 'reset', label: 'Reset password' },
  { kind: 'divider', id: 'd1' },
  { id: 'archive', label: 'Archive', danger: true },
  { id: 'apply', label: 'Apply theme' },
];

describe('menuMove', () => {
  it.each([
    ['ArrowDown', 'next'],
    ['ArrowUp', 'previous'],
    ['Home', 'first'],
    ['End', 'last'],
    ['ArrowRight', null],
    ['a', null],
  ])('%s → %s', (key, move) => {
    expect(menuMove(key)).toBe(move);
  });
});

describe('openMove', () => {
  it.each([
    ['ArrowDown', 'first'],
    ['Enter', 'first'],
    [' ', 'first'],
    ['ArrowUp', 'last'],
    ['Tab', null],
  ])('%s opens at %s', (key, move) => {
    expect(openMove(key)).toBe(move);
  });
});

describe('rovingItems', () => {
  it('treats dividers and disabled items as skippable', () => {
    expect(rovingItems(ENTRIES).map((item) => item.disabled)).toEqual([
      false,
      true,
      false,
      true,
      false,
      false,
    ]);
  });
});

describe('typeaheadMatch', () => {
  it.each([
    ['r', 0, 2],
    ['r', 2, 0],
    ['re', 0, 0],
    ['res', 0, 2],
    ['a', 0, 4],
    ['a', 4, 5],
    ['aa', 4, 5],
    ['AP', 0, 5],
    ['x', 0, -1],
    ['resend', 0, -1],
  ] as const)('"%s" from %i → %i', (query, from, to) => {
    expect(typeaheadMatch(ENTRIES, query, from)).toBe(to);
  });
});

describe('label entries', () => {
  const WITH_LABEL: readonly MenuEntry[] = [
    { kind: 'label', id: 'name', label: 'Sam Adeyemi' },
    { id: 'overview', label: 'Platform overview' },
    { kind: 'divider', id: 'd1' },
    { id: 'sign-out', label: 'Sign out' },
  ];

  it('are skipped by the roving list', () => {
    expect(rovingItems(WITH_LABEL).map((item) => item.disabled)).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });

  it.each([
    ['s', 1, 3],
    ['s', 3, 3],
    ['sa', 0, -1],
    ['p', 3, 1],
  ] as const)('are never a typeahead match: "%s" from %i → %i', (query, from, to) => {
    expect(typeaheadMatch(WITH_LABEL, query, from)).toBe(to);
  });

  it('are not items', () => {
    expect(WITH_LABEL.map(isItem)).toEqual([false, true, false, true]);
  });
});
