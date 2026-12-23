import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ORG_UNIT_NAMES_IN_ORDER } from '@open-lms/contracts';
import { seedOrganisation, seedUnit } from '@open-lms/db/testing';
import { namesIn, openWorld, type Caller, type World } from '../../__tests__/org-tree-world.js';

let w: World;
let admin: Caller;
let parent: string;

beforeAll(async () => {
  w = await openWorld();
  const org = await seedOrganisation(w.db);
  admin = await w.signedIn(org, 'admin');
  parent = await seedUnit(w.db, org, { name: 'Parent' });
  // Put in backwards, so the order asked for is not the order they were made in.
  for (const name of [...ORG_UNIT_NAMES_IN_ORDER].reverse()) {
    await seedUnit(w.db, org, { name, parentId: parent });
  }
});

afterAll(async () => {
  await w.close();
});

/** Every page of a list, read one after the other with the cursor each page gives. */
async function allPages(query: string): Promise<string[]> {
  const names: string[] = [];
  let cursor: string | null = null;
  do {
    const page = cursor === null ? query : `${query}&cursor=${cursor}`;
    const res = await w.as(admin).get(`/org-units?${page}`);
    names.push(...namesIn(res.body));
    cursor = (res.body as { nextCursor: string | null }).nextCursor;
  } while (cursor !== null);
  return names;
}

describe('the order of the units under one parent', () => {
  it('is the pinned one, with spaces, hyphens, accents and mixed case', async () => {
    expect(await allPages(`parentId=${parent}&limit=100`)).toEqual(ORG_UNIT_NAMES_IN_ORDER);
  });

  it.each([1, 2, 3, 5])(
    'is the same read %i at a time, nothing twice and nothing left out',
    async (limit) => {
      expect(await allPages(`parentId=${parent}&limit=${limit}`)).toEqual(ORG_UNIT_NAMES_IN_ORDER);
    },
  );

  it('is the order of a search too', async () => {
    const found = ORG_UNIT_NAMES_IN_ORDER.filter((name) => /sales/i.test(name));
    expect(await allPages(`parentId=${parent}&q=sales&limit=2`)).toEqual(found);
  });
});
