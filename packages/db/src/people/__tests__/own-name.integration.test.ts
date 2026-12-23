import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditAbout, personRow, seedSignedIn } from '../../__tests__/people.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../__tests__/test-db.js';
import * as schema from '../../schema.js';
import { changeOwnName, findOwnName } from '../own-name.js';
import { type PeopleActor } from '../types.js';

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

/** Someone signed in who holds no role at all. */
async function learner(overrides = {}): Promise<PeopleActor> {
  const id = await seedSignedIn(t.db, org, { displayName: 'Before', ...overrides });
  return { id, organisationId: org, requestId: `request-${id}` };
}

const FROM_A_DIRECTORY = [
  ['a directory over SCIM', { source: 'scim', sourceId: 'dir-1' }],
  ['a SCIM directory that gave no id', { source: 'scim' }],
  ['a connector', { source: 'hr-system', sourceId: 'hr-1' }],
  ['a directory that took over someone added by hand', { scimUserName: 'before' }],
  ['a directory that sent the parts of a name', { scimName: { givenName: 'Before' } }],
] as const;

describe('changeOwnName', () => {
  it('changes the name of someone with no role, and nothing else about them', async () => {
    const me = await learner();
    const before = await personRow(t.db, me.id);

    const outcome = await changeOwnName(t.db, me, 'After');

    expect(outcome).toMatchObject({ ok: true, person: { id: me.id, displayName: 'After' } });
    const after = await personRow(t.db, me.id);
    expect(after).toEqual({ ...before, displayName: 'After', updatedAt: after?.updatedAt });
  });

  it('records the person as the one who changed themselves, and never the name', async () => {
    const me = await learner();
    await changeOwnName(t.db, me, 'After');

    expect(await auditAbout(t.db, me.id)).toEqual([
      {
        action: 'person.updated',
        actorType: 'person',
        actorId: me.id,
        organisationId: org,
        details: { changed: ['displayName'] },
        requestId: me.requestId,
      },
    ]);
  });

  it('records nothing when the name is the one they have', async () => {
    const me = await learner();
    expect(await changeOwnName(t.db, me, 'Before')).toMatchObject({ ok: true });
    expect(await auditAbout(t.db, me.id)).toEqual([]);
  });

  it.each(FROM_A_DIRECTORY)('refuses a name that comes from %s', async (_what, from) => {
    const me = await learner({ email: `${crypto.randomUUID()}@example.test`, ...from });
    try {
      expect(await changeOwnName(t.db, me, 'After')).toEqual({
        ok: false,
        refused: 'name_from_directory',
      });
      expect(await personRow(t.db, me.id)).toMatchObject({ displayName: 'Before' });
      expect(await auditAbout(t.db, me.id)).toEqual([]);
    } finally {
      await t.db.delete(schema.users).where(eq(schema.users.id, me.id));
    }
  });

  it('refuses someone deactivated since the request started', async () => {
    const me = await learner({ status: 'deactivated', deactivatedAt: new Date() });
    expect(await changeOwnName(t.db, me, 'After')).toEqual({ ok: false, refused: 'not_allowed' });
    expect(await personRow(t.db, me.id)).toMatchObject({ displayName: 'Before' });
  });

  it('refuses an id from another organisation', async () => {
    const me = await learner();
    const elsewhere = { ...me, organisationId: await seedOrganisation(t.db) };
    expect(await changeOwnName(t.db, elsewhere, 'After')).toMatchObject({ ok: false });
    expect(await personRow(t.db, me.id)).toMatchObject({ displayName: 'Before' });
  });
});

describe('findOwnName', () => {
  it('says the name and that a person added by hand may change it', async () => {
    const me = await learner();
    expect(await findOwnName(t.db, me)).toEqual({ displayName: 'Before', canChange: true });
  });

  it.each(FROM_A_DIRECTORY)('says a name from %s cannot be changed here', async (_what, from) => {
    const me = await learner(from);
    try {
      expect(await findOwnName(t.db, me)).toEqual({ displayName: 'Before', canChange: false });
    } finally {
      await t.db.delete(schema.users).where(eq(schema.users.id, me.id));
    }
  });

  it('finds nobody in another organisation', async () => {
    const me = await learner();
    const organisationId = await seedOrganisation(t.db);
    expect(await findOwnName(t.db, { id: me.id, organisationId })).toBeUndefined();
  });
});
