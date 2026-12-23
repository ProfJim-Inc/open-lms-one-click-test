import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ORG_UNIT_NAMES_IN_ORDER } from '@open-lms/contracts';
import { listUnits, wholeOrganisation, type UnitPage } from '@open-lms/db';
import {
  openRealPostgres,
  seedOrganisation,
  seedUnit,
  type RealPostgres,
  type TestDb,
} from '@open-lms/db/testing';

// The embedded database of the other tests orders text one way only. A real server orders it by
// the language it was installed with, which is where the order of units used to change. This
// needs TEST_POSTGRES_URL, a real Postgres whose user may create a database.
const url = process.env.TEST_POSTGRES_URL;

// Without this, dropping the variable from CI would skip every test below and stay green.
it.runIf(process.env.CI)('has a real Postgres to run on in CI', () => {
  expect(url).toBeTruthy();
});

describe.skipIf(!url)('the order of units on a real Postgres', { timeout: 60_000 }, () => {
  let real: RealPostgres;
  let db: TestDb;
  let org: string;
  let parent: string;

  beforeAll(async () => {
    real = await openRealPostgres(url ?? '', 'org_units_order');
    db = real.db as unknown as TestDb;
    org = await seedOrganisation(db);
    parent = await seedUnit(db, org, { name: 'Parent' });
    for (const name of [...ORG_UNIT_NAMES_IN_ORDER].reverse()) {
      await seedUnit(db, org, { name, parentId: parent });
    }
  });

  afterAll(async () => {
    await real.close();
  });

  it.each([100, 3, 1])('is the pinned one, read %i at a time', async (limit) => {
    const names: string[] = [];
    let after: UnitPage['next'] = null;
    do {
      const page = await listUnits(db, wholeOrganisation(org), {
        parentId: parent,
        limit,
        after: after ?? undefined,
      });
      names.push(...(page?.items.map((unit) => unit.name) ?? []));
      after = page?.next ?? null;
    } while (after);
    expect(names).toEqual(ORG_UNIT_NAMES_IN_ORDER);
  });
});
