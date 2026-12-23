import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { seedSignedIn } from '../../__tests__/people.js';
import { wholeOrganisation } from '../../unit-scope.js';
import { readOverview, type OverviewAsk } from '../read.js';

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

const DAY = 24 * 60 * 60 * 1000;
// Written before the snapshot is read, so a margin keeps "just short" short of the threshold.
const MARGIN = 60_000;
const daysAgo = (days: number, plusMs = 0) => new Date(Date.now() - days * DAY + plusMs);

const ask = (organisationId: string, more: Partial<OverviewAsk> = {}): OverviewAsk => ({
  organisationId,
  days: 30,
  people: wholeOrganisation(organisationId),
  ...more,
});

const deactivated = { status: 'deactivated' as const, deactivatedAt: new Date() };

describe('the people figures', () => {
  let org: string;

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
    const elsewhere = await seedOrganisation(t.db);
    await seedSignedIn(t.db, org);
    await seedSignedIn(t.db, org);
    await seedPerson(t.db, org);
    await seedPerson(t.db, org, deactivated);
    // Removed by the directory: SCIM delete deactivates, so they are one of the deactivated.
    await seedPerson(t.db, org, { ...deactivated, source: 'scim', scimDeletedAt: new Date() });
    await seedSignedIn(t.db, elsewhere);
    await seedPerson(t.db, elsewhere);
  });

  it('counts each status in the organisation and nowhere else', async () => {
    const { people } = await readOverview(t.db, ask(org));
    expect(people).toEqual({ active: 2, invited: 1, deactivated: 2 });
  });

  it('answers zeros for an organisation with nobody in it', async () => {
    const empty = await seedOrganisation(t.db);
    const { people } = await readOverview(t.db, ask(empty));
    expect(people).toEqual({ active: 0, invited: 0, deactivated: 0 });
  });

  it('reads nothing about people when the caller may not see them', async () => {
    const answer = await readOverview(t.db, ask(org, { people: undefined }));
    expect(answer.people).toBeUndefined();
    expect(answer.invitedNotSignedIn).toBeUndefined();
  });
});

describe('people invited long ago who never signed in', () => {
  let org: string;

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
    await seedPerson(t.db, org, { createdAt: daysAgo(14, -MARGIN) });
    await seedPerson(t.db, org, { createdAt: daysAgo(40) });
    await seedPerson(t.db, org, { createdAt: daysAgo(14, MARGIN) });
    await seedSignedIn(t.db, org, { createdAt: daysAgo(40) });
    await seedPerson(t.db, org, { ...deactivated, createdAt: daysAgo(40) });
  });

  it('counts those invited more than 14 days before the snapshot, still invited', async () => {
    const answer = await readOverview(t.db, ask(org));
    expect(answer.invitedNotSignedIn).toBe(2);
  });
});

describe('the snapshot', () => {
  it('reads every figure at one moment, the moment it reports', async () => {
    const org = await seedOrganisation(t.db);
    const before = Date.now();
    const answer = await readOverview(t.db, ask(org, { days: 7 }));
    expect(answer.asOf.getTime()).toBeGreaterThanOrEqual(before - 5000);
    expect(answer.from.getTime()).toBe(answer.asOf.getTime() - 7 * DAY);
  });
});
