// The order of the units under one parent, as the API gives it. It is `compareOrgUnits` of the
// contracts written out again: a journey file loads this mock for its data when the tests are only
// being listed, before anything is built, so the mock cannot load the contracts' own code. A test
// holds the two together (scripts/__tests__/mock-org-tree-order.test.mjs).

interface Ordered {
  id: string;
  name: string;
}

const sortKey = (name: string): string =>
  name.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());

const codePoints = (text: string): number[] =>
  Array.from(text, (character) => character.codePointAt(0) ?? 0);

function byCodePoint(a: string, b: string): number {
  const [left, right] = [codePoints(a), codePoints(b)];
  const at = left.findIndex((point, index) => point !== right[index]);
  return at === -1
    ? Math.sign(left.length - right.length)
    : Math.sign((left[at] ?? 0) - (right[at] ?? -1));
}

/** By name, only A to Z losing their case, code point by code point; then by id. */
export const inApiOrder = (a: Ordered, b: Ordered): number =>
  byCodePoint(sortKey(a.name), sortKey(b.name)) || byCodePoint(a.id, b.id);
