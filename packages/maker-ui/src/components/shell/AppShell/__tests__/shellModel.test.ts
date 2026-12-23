import { describe, expect, it } from 'vitest';
import type { ShellLayout, ShellNavMode, ShellNavSection } from '../AppShell.types';
import { badgeText, isNavSection, MAX_BADGE, resolveLayout, sectionHolds } from '../shellModel';

describe('resolveLayout', () => {
  const cases: Array<[ShellNavMode, boolean, boolean, ShellLayout]> = [
    ['auto', true, false, 'phone'],
    ['auto', false, false, 'rail'],
    ['auto', false, true, 'full'],
    ['auto', true, true, 'phone'],
    ['compact', true, false, 'phone'],
    ['compact', false, false, 'rail'],
    ['compact', false, true, 'rail'],
    ['full', true, false, 'full'],
    ['rail', false, true, 'rail'],
    ['phone', false, true, 'phone'],
  ];

  it.each(cases)('mode %s, phone %s, wide %s → %s', (mode, phone, wide, expected) => {
    expect(resolveLayout(mode, { phone, wide })).toBe(expected);
  });
});

describe('nav sections', () => {
  const page = (key: string) => ({ key, label: key, href: `/${key}`, icon: null });
  const settings: ShellNavSection = {
    key: 'settings',
    label: 'Settings',
    icon: null,
    items: [page('themes'), page('access')],
  };

  it('tells a section from a page link', () => {
    expect(isNavSection(settings)).toBe(true);
    expect(isNavSection(page('overview'))).toBe(false);
  });

  it.each([
    ['access', true],
    ['overview', false],
    [undefined, false],
  ])('holds %s → %s', (activeKey, expected) => {
    expect(sectionHolds(settings, activeKey)).toBe(expected);
  });
});

describe('badgeText', () => {
  it.each([
    [0, '0'],
    [6, '6'],
    [MAX_BADGE, '99'],
    [MAX_BADGE + 1, '99+'],
    [12480, '99+'],
    ['New', 'New'],
  ])('%s → %s', (count, text) => {
    expect(badgeText(count)).toBe(text);
  });
});
