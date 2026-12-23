import { describe, expect, it } from 'vitest';
import { compareOrgUnits, ORG_UNIT_NAMES_IN_ORDER, orgUnitSortKey } from '../org-unit-order.js';

const unit = (name: string, id = name) => ({ id, name });
const sorted = (names: readonly string[]): string[] =>
  names
    .map((name) => unit(name))
    .sort(compareOrgUnits)
    .map(({ name }) => name);

describe('the order of the units under one parent', () => {
  it('gives the pinned order from any starting order', () => {
    const backwards = [...ORG_UNIT_NAMES_IN_ORDER].reverse();
    const mixed = [...backwards.filter((_, at) => at % 2 === 0), ...ORG_UNIT_NAMES_IN_ORDER];
    expect(sorted(backwards)).toEqual(ORG_UNIT_NAMES_IN_ORDER);
    expect(sorted([...new Set(mixed)])).toEqual(ORG_UNIT_NAMES_IN_ORDER);
  });

  it.each([
    ['a space before a letter', 'Sales West', 'Salesforce'],
    ['a space before a hyphen', 'Sales West', 'sales-east'],
    ['a hyphen before a letter', 'sales-east', 'Salesforce'],
    ['a shorter name before a longer one that starts with it', 'SALES', 'Sales 2'],
    ['a plain letter before an accented one', 'Zebra', '\u00c9cole'],
    ['an accented capital before the small one', '\u00c9cole', '\u00e9clair'],
    ['a character of two code units by its code point', '\uff71 desk', '\u{1f600} desk'],
  ])('puts %s', (_what, first, second) => {
    expect(sorted([second, first])).toEqual([first, second]);
  });

  it('takes no notice of the case of the letters A to Z', () => {
    expect(orgUnitSortKey('QA-Team')).toBe('qa-team');
    expect(sorted(['qa-b', 'QA-a', 'alpha', 'Beta'])).toEqual(['alpha', 'Beta', 'QA-a', 'qa-b']);
  });

  it('leaves every other character as it is, as the database does', () => {
    expect(orgUnitSortKey('\u00c9COLE \u0130')).toBe('\u00c9cole \u0130');
  });

  it('falls back on the id for two units with one name, so it never flips', () => {
    const [first, second] = [unit('Twin', 'a'), unit('twin', 'b')];
    expect([compareOrgUnits(first, second), compareOrgUnits(second, first)]).toEqual([-1, 1]);
  });

  it('is zero only for the same unit', () => {
    expect(compareOrgUnits(unit('Twin', 'a'), unit('Twin', 'a'))).toBe(0);
  });
});
