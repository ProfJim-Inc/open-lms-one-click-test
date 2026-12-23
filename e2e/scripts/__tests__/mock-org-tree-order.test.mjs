// The mock must list units in the API's order, or a journey that renames or moves one would see
// it jump on the next read, where the real screen would not.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareOrgUnits, ORG_UNIT_NAMES_IN_ORDER } from '@open-lms/contracts';
import { createUnit } from '../../mock-api/org-tree-change.ts';
import { seedTree, UNITS } from '../../mock-api/org-tree-data.ts';
import { inApiOrder } from '../../mock-api/org-tree-order.ts';
import { listUnits } from '../../mock-api/org-tree-read.ts';

const NOW = '2026-12-01T10:00:00.000Z';
const names = (list) => list.items.map((unit) => unit.name);

/** The pinned names under a unit that had none, put in backwards. */
function withNames() {
  const tree = seedTree();
  for (const name of [...ORG_UNIT_NAMES_IN_ORDER].reverse()) {
    assert.ok(createUnit(tree, { name, kind: 'team', parentId: UNITS.facilities }, NOW).ok, name);
  }
  return tree;
}

test('units come in the pinned order, with spaces, hyphens, accents and mixed case', () => {
  const list = listUnits(withNames(), 'all', { limit: 100, parentId: UNITS.facilities });
  assert.deepEqual(names(list), ORG_UNIT_NAMES_IN_ORDER);
});

test('the order holds page by page', () => {
  const tree = withNames();
  const seen = [];
  let cursor;
  do {
    const page = listUnits(tree, 'all', { limit: 3, parentId: UNITS.facilities, cursor });
    seen.push(...names(page));
    cursor = page.nextCursor ?? undefined;
  } while (cursor !== undefined);
  assert.deepEqual(seen, ORG_UNIT_NAMES_IN_ORDER);
});

test('a search lists what it finds in the same order', () => {
  const found = ORG_UNIT_NAMES_IN_ORDER.filter((name) => /sales/i.test(name));
  const asked = { limit: 100, parentId: UNITS.facilities, q: 'sales' };
  assert.deepEqual(names(listUnits(withNames(), 'all', asked)), found);
});

test('the mock orders any two units as the contracts do, the same name included', () => {
  const units = [...ORG_UNIT_NAMES_IN_ORDER, 'Twin', 'twin', 'TWIN'].map((name, at) => ({
    id: `id-${String(at % 7)}-${String(at)}`,
    name,
  }));
  for (const a of units) {
    for (const b of units) {
      assert.equal(inApiOrder(a, b), compareOrgUnits(a, b), `${a.name} and ${b.name}`);
    }
  }
});
