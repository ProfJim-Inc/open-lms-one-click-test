import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { saveContextPolicy, type ContextPolicyWanted } from '../context-policies.js';
import { contextPolicies, courses } from '../schema.js';
import { pageOf } from './audit-log.js';
import { auditAbout, seedActor } from './people.js';
import { openTestDb, reasonOf, seedOrganisation, type OpenTestDb } from './test-db.js';
import { type PeopleActor } from '../people/types.js';

let t: OpenTestDb;
let admin: PeopleActor;
let itemId: string;

beforeAll(async () => {
  t = await openTestDb();
  admin = await seedActor(t.db, await seedOrganisation(t.db), 'admin');
});
afterAll(() => t.close());
beforeEach(() => {
  itemId = crypto.randomUUID();
});

const save = (allowedFields: ContextPolicyWanted['allowedFields'], by = admin) =>
  saveContextPolicy(t.db, by, { itemId, allowedFields });
const stored = async (organisationId = admin.organisationId) =>
  (
    await t.db
      .select({ allowedFields: contextPolicies.allowedFields })
      .from(contextPolicies)
      .where(
        and(eq(contextPolicies.organisationId, organisationId), eq(contextPolicies.itemId, itemId)),
      )
  ).map((row) => row.allowedFields);
const detailsKept = async () => (await auditAbout(t.db, itemId)).map((event) => event.details);

describe('saving what an item may read about a learner', () => {
  it('records who changed it, in which request, and that nothing was allowed before', async () => {
    expect((await save(['role', 'team'])).allowedFields).toEqual(['role', 'team']);

    expect(await stored()).toEqual([['role', 'team']]);
    expect(await auditAbout(t.db, itemId)).toEqual([
      {
        action: 'context_policy.updated',
        actorType: 'person',
        actorId: admin.id,
        organisationId: admin.organisationId,
        requestId: admin.requestId,
        details: { allowedFields: ['role', 'team'], previousAllowedFields: [] },
      },
    ]);
  });

  it('records the fields before and after each change, down to nothing', async () => {
    await save(['role']);
    await save(['role', 'skills']);
    await save([]);

    expect(await detailsKept()).toEqual([
      { allowedFields: ['role'], previousAllowedFields: [] },
      { allowedFields: ['role', 'skills'], previousAllowedFields: ['role'] },
      { allowedFields: [], previousAllowedFields: ['role', 'skills'] },
    ]);
  });

  it('records nothing when the same fields are saved again, in any order', async () => {
    await save([]);
    expect(await detailsKept()).toEqual([]);

    await save(['role', 'team']);
    await save(['team', 'role']);
    expect(await detailsKept()).toHaveLength(1);
    expect(await stored()).toEqual([['team', 'role']]);
  });

  it('keeps another organisation out of both the policy and the record', async () => {
    const other = await seedActor(t.db, await seedOrganisation(t.db), 'admin');
    await save(['role']);
    await save(['deals'], other);

    expect(await stored()).toEqual([['role']]);
    expect(await stored(other.organisationId)).toEqual([['deals']]);
    expect((await pageOf(t.db, other.organisationId)).events).toMatchObject([
      { actor: { id: other.id }, details: { allowedFields: ['deals'], previousAllowedFields: [] } },
    ]);
  });

  it('names the coach in the log', async () => {
    const [coach] = await t.db
      .insert(courses)
      .values({ organisationId: admin.organisationId, title: 'Discovery call coach' })
      .returning();
    itemId = coach.id;
    await save(['skills']);

    const { events } = await pageOf(t.db, admin.organisationId);
    expect(events.find((event) => event.subject.id === itemId)).toMatchObject({
      action: 'context_policy.updated',
      subject: { type: 'course', name: 'Discovery call coach', status: 'active' },
      details: { allowedFields: ['skills'], previousAllowedFields: [] },
    });
  });

  it('keeps the old policy when its record cannot be written', async () => {
    await save(['role']);
    // The actor id goes only into the record, so only the record fails.
    const broken = { ...admin, id: 'not-an-id' };

    expect(await reasonOf(save(['role', 'deals'], broken))).toContain('uuid');

    expect(await stored()).toEqual([['role']]);
    expect(await detailsKept()).toHaveLength(1);
  });
});
