import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { auditAbout, policy, roleRows, seedActor } from '../../__tests__/people.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { auditEvents, enrolmentRules, enrolments, orgUnitMembers, users } from '../../schema.js';
import { importPeople, takenEmails, type ImportedPerson } from '../import.js';
import { type PeopleActor } from '../types.js';

const RULES = { people: policy('people'), roles: policy('roles') };

let t: OpenTestDb;
let org: string;
let admin: PeopleActor;

beforeAll(async () => {
  t = await openTestDb();
});

beforeEach(async () => {
  org = await seedOrganisation(t.db);
  admin = await seedActor(t.db, org, 'admin');
});

afterAll(async () => {
  await t.close();
});

const person = (email: string, extra: Partial<ImportedPerson> = {}): ImportedPerson => ({
  email,
  displayName: null,
  ...extra,
});
const run = (people: ImportedPerson[], actor = admin) =>
  importPeople(t.db, actor, RULES, { people, existing: 0 });
const idOf = async (email: string) =>
  (await t.db.select().from(users).where(eq(users.email, email)))[0]?.id;
const inOrg = () => t.db.select().from(users).where(eq(users.organisationId, org));

describe('importPeople', () => {
  it('leaves the records that adding a person by hand leaves', async () => {
    const unitId = await seedUnit(t.db, org);
    await run([person('ada@example.test', { displayName: 'Ada', role: 'manager', unitId })]);

    const ada = await idOf('ada@example.test');
    const by = { actorType: 'person', actorId: admin.id, organisationId: org };
    expect((await auditAbout(t.db, ada)).map((row) => ({ ...row }))).toEqual(
      expect.arrayContaining([
        { ...by, action: 'person.created', details: {}, requestId: admin.requestId },
        { ...by, action: 'role.given', details: { role: 'manager' }, requestId: admin.requestId },
        { ...by, action: 'unit.member_added', details: { unitId }, requestId: admin.requestId },
      ]),
    );
    expect(await auditAbout(t.db, org)).toMatchObject([
      { action: 'person.imported', details: { added: '1', existing: '0' } },
    ]);
  });

  it('enrols the new people by the rules of their team and of the whole organisation', async () => {
    const unitId = await seedUnit(t.db, org);
    const [ofTeam, ofAll] = [await seedCourse(t.db, org), await seedCourse(t.db, org)];
    await t.db.insert(enrolmentRules).values([
      { organisationId: org, courseId: ofTeam, kind: 'unit', orgUnitId: unitId },
      { organisationId: org, courseId: ofAll, kind: 'organisation' },
    ]);

    await run([person('in@example.test', { unitId }), person('out@example.test')]);

    const coursesOf = async (email: string) =>
      (
        await t.db
          .select()
          .from(enrolments)
          .where(eq(enrolments.userId, await idOf(email)))
      )
        .map((row) => row.courseId)
        .sort();
    expect(await coursesOf('in@example.test')).toEqual([ofTeam, ofAll].sort());
    expect(await coursesOf('out@example.test')).toEqual([ofAll]);
  });

  it('gives nothing to someone added since the file was read, and counts them as here', async () => {
    const unitId = await seedUnit(t.db, org);
    const late = await seedPerson(t.db, org, { email: 'late@example.test', displayName: 'Late' });

    const outcome = await run([
      person('late@example.test', { displayName: 'Other', role: 'manager', unitId }),
      person('new@example.test'),
    ]);

    expect(outcome).toEqual({
      ok: true,
      added: [{ id: await idOf('new@example.test'), ...person('new@example.test') }],
    });
    expect((await inOrg()).find((row) => row.id === late)?.displayName).toBe('Late');
    expect(await roleRows(t.db, late)).toEqual([]);
    expect(await t.db.select().from(orgUnitMembers).where(eq(orgUnitMembers.userId, late))).toEqual(
      [],
    );
    expect(await auditAbout(t.db, org)).toMatchObject([{ details: { added: '1', existing: '1' } }]);
  });

  it('writes nothing when a team is gone, or belongs to another organisation', async () => {
    const theirs = await seedUnit(t.db, await seedOrganisation(t.db));
    for (const unitId of [crypto.randomUUID(), theirs]) {
      const people = [person('a@example.test'), person('b@example.test', { unitId })];
      expect(await run(people)).toEqual({ ok: false, refused: 'gone' });
    }
    expect((await inOrg()).map((row) => row.id)).toEqual([admin.id]);
    expect(
      await t.db.select().from(auditEvents).where(eq(auditEvents.organisationId, org)),
    ).toEqual([]);
  });

  it.each([
    ['someone who no longer manages people', 'manager', undefined, 'not_allowed'],
    ['the IT admin role, even from one', 'it_admin', 'it_admin', 'role_above_actor'],
    ['a role above the caller', 'admin', 'it_admin', 'role_above_actor'],
  ])('refuses %s', async (_what, holds, role, refused) => {
    const actor = await seedActor(t.db, org, holds);
    expect(await run([person('x@example.test', { role })], actor)).toEqual({ ok: false, refused });
    expect(await idOf('x@example.test')).toBeUndefined();
  });
});

describe('takenEmails', () => {
  it("finds emails and a sync's user names, in this organisation only", async () => {
    await seedPerson(t.db, org, { email: 'mail@example.test', scimUserName: 'Login@Example.test' });
    await seedPerson(t.db, await seedOrganisation(t.db), { email: 'theirs@example.test' });
    const asked = ['mail@example.test', 'login@example.test', 'theirs@example.test', 'no@x.test'];

    const taken = await takenEmails(t.db, org, asked);

    expect(asked.filter((email) => taken.has(email))).toEqual(asked.slice(0, 2));
    expect((await takenEmails(t.db, org, [])).size).toBe(0);
  });
});
