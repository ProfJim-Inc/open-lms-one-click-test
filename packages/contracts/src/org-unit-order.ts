// The order of the units under one parent is one rule, the same wherever it is worked out: the
// database lists by it (packages/db/src/schema/org-units.ts, `orgUnitSortName`) and a screen that
// places a unit without asking again uses this file. It names no language and no install setting,
// so two servers never disagree: only A to Z lose their case, and what is left is compared
// character by character, by code point. A space, a hyphen and a digit so come before a letter,
// and an accented letter after `z`.

interface Ordered {
  id: string;
  name: string;
}

/** What a name is ordered by: the letters A to Z made small, everything else as it is. */
export const orgUnitSortKey = (name: string): string =>
  name.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());

const codePoints = (text: string): number[] =>
  Array.from(text, (character) => character.codePointAt(0) ?? 0);

// Not `<` on the strings: that compares halves of a character outside the first plane, and the
// database compares whole characters.
function byCodePoint(a: string, b: string): number {
  const [left, right] = [codePoints(a), codePoints(b)];
  const at = left.findIndex((point, index) => point !== right[index]);
  return at === -1
    ? Math.sign(left.length - right.length)
    : Math.sign((left[at] ?? 0) - (right[at] ?? -1));
}

/** The order of two units under one parent: by name, then by id so that it never flips. */
export const compareOrgUnits = (a: Ordered, b: Ordered): number =>
  byCodePoint(orgUnitSortKey(a.name), orgUnitSortKey(b.name)) || byCodePoint(a.id, b.id);

/**
 * Names in the order every side must give them: the cases where a language's own order, or one
 * install's, would say otherwise. The database, the web and the mock API are each tested with it.
 */
export const ORG_UNIT_NAMES_IN_ORDER: readonly string[] = [
  'alpha',
  'Beta',
  'SALES',
  'Sales 2',
  'Sales West',
  'sales-east',
  'Sales_ops',
  'Salesforce',
  'Zebra',
  '\u00c9cole',
  '\u00e9clair',
  '\uff71 desk',
  '\u{1f600} desk',
];
