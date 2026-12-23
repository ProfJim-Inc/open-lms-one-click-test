import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ErrorBody, IMPORT_LIMITS, ImportCheckResponse, ImportResponse } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { allAudit, as, roleRows, seedPrincipal } from '../../__tests__/people.js';
import { type Principal } from '../../auth/principal.js';

let t: OpenTestDb;
let org: string;
let admin: Principal;

beforeAll(async () => {
  t = await openTestDb();
});

beforeEach(async () => {
  org = await seedOrganisation(t.db);
  admin = await seedPrincipal(t, org, 'admin');
});

afterAll(async () => {
  await t.close();
});

const send = (path: string, file: string | Buffer, caller = admin, type = 'text/csv') =>
  as(t, caller).post(path).set('content-type', type).send(file);
const CHECK = '/people/import/check';
const IMPORT = '/people/import';

const check = async (file: string, caller = admin) => {
  const res = await send(CHECK, file, caller);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return ImportCheckResponse.parse(res.body);
};
const peopleOf = async (organisationId: string) =>
  (await t.db.select().from(schema.users)).filter((row) => row.organisationId === organisationId);
const errorOf = (body: unknown) => ErrorBody.parse(body).error;
const reasons = ({ rows }: ImportCheckResponse) =>
  Object.fromEntries(rows.map((row) => [row.line, row.reason ?? row.outcome]));

describe('checking a file', () => {
  it('says of each line whether it is new, here already or refused, refused first', async () => {
    await seedPerson(t.db, org, { email: 'here@example.test' });
    const sales = await seedUnit(t.db, org, { name: 'Sales' });
    await seedUnit(t.db, org, { name: 'North', parentId: sales });
    await seedUnit(t.db, org, { name: 'North' });
    const file = [
      'email,name,team,role,phone',
      'new@example.test,New,sales,Manager,1',
      'HERE@example.test,Else,No such team,emperor,',
      ',Nobody,,,',
      'a at b,Bad,,,',
      'new@example.test,Twice,,,',
      'team@example.test,T,Marketing,,',
      'north@example.test,N,North,,',
      'path@example.test,P,Sales > North,,',
      'role@example.test,R,,emperor,',
      'it@example.test,I,,it_admin,',
      `long@example.test,${'x'.repeat(201)},,,`,
      'plain@example.test,,,Learner,',
    ].join('\n');

    const answer = await check(file);

    expect(answer.counts).toEqual({ new: 3, existing: 1, refused: 8 });
    expect(answer.ignoredColumns).toEqual(['phone']);
    expect(answer.encoding).toBe('utf-8');
    expect(reasons(answer)).toEqual({
      2: 'new',
      3: 'existing',
      4: 'no_email',
      5: 'invalid_email',
      6: 'duplicate',
      7: 'unknown_team',
      8: 'ambiguous_team',
      9: 'new',
      10: 'unknown_role',
      11: 'role_not_allowed',
      12: 'invalid_name',
      13: 'new',
    });
    expect(answer.rows.map((row) => row.line).slice(-4)).toEqual([2, 3, 9, 13]);
    expect(answer.rows.find((row) => row.line === 2)).toEqual({
      line: 2,
      email: 'new@example.test',
      displayName: 'New',
      team: 'sales',
      role: 'Manager',
      outcome: 'new',
    });
  });

  it('changes nothing', async () => {
    const before = [await peopleOf(org), await allAudit(t)];
    await check('email\nnew@example.test');
    expect([await peopleOf(org), await allAudit(t)]).toEqual(before);
  });

  const numbered = (what: string) =>
    Array.from({ length: IMPORT_LIMITS.rowsShown + 7 }, (_, n) => `${what}${n}`);

  it('shows every refused line, however many', async () => {
    const bad = numbered('bad');
    const answer = await check(['email', 'a@x.test', ...bad].join('\n'));

    expect(answer.rows).toHaveLength(bad.length);
    expect(answer.rows.every((row) => row.outcome === 'refused')).toBe(true);
    expect(answer.rowsLeftOut).toBe(1);
  });

  it('shows the first lines of a long file and counts all of them', async () => {
    const people = numbered('p').map((name) => `${name}@x.test`);
    const answer = await check(['email', ...people, 'bad'].join('\n'));

    expect(answer.counts).toEqual({ new: people.length, existing: 0, refused: 1 });
    expect(answer.rows).toHaveLength(IMPORT_LIMITS.rowsShown);
    expect(answer.rows[0].reason).toBe('invalid_email');
    expect(answer.rowsLeftOut).toBe(8);
  });

  it('tells nothing of another organisation, neither its people nor its teams', async () => {
    const other = await seedOrganisation(t.db);
    await seedPerson(t.db, other, { email: 'theirs@example.test' });
    await seedUnit(t.db, other, { name: 'Their team' });

    const answer = await check('email,team\ntheirs@example.test,\nx@example.test,Their team');

    expect(reasons(answer)).toEqual({ 2: 'new', 3: 'unknown_team' });
  });

  it("counts a sync's user name as taken", async () => {
    await seedPerson(t.db, org, { email: 'a@example.test', scimUserName: 'Sync@Example.test' });
    expect((await check('email\nsync@example.test')).counts.existing).toBe(1);
  });
});

describe('importing a file', () => {
  it('adds the new people with their team and role, and leaves the others as they are', async () => {
    const here = await seedPerson(t.db, org, { email: 'here@example.test', displayName: 'Here' });
    const unitId = await seedUnit(t.db, org, { name: 'Sales' });
    const file = [
      'email,name,team,role',
      'new@example.test,=1+1,Sales,manager',
      'plain@example.test,,,',
      'here@example.test,Renamed,Sales,manager',
    ].join('\n');

    const res = await send(IMPORT, file);

    expect(res.status).toBe(200);
    expect(ImportResponse.parse(res.body)).toEqual({ added: 2, existing: 1, skipped: 0 });
    const people = await peopleOf(org);
    const added = people.find((row) => row.email === 'new@example.test');
    expect(added).toMatchObject({
      displayName: '=1+1',
      status: 'invited',
      externalId: null,
      source: 'manual',
    });
    expect(await roleRows(t, added?.id ?? '')).toEqual([{ role: 'manager', source: 'manual' }]);
    expect(people.find((row) => row.id === here)?.displayName).toBe('Here');
    expect(await roleRows(t, here)).toEqual([]);
    const places = await t.db.select().from(schema.orgUnitMembers);
    expect(places.filter((row) => row.orgUnitId === unitId).map((row) => row.userId)).toEqual([
      added?.id,
    ]);
    expect((await t.db.select().from(schema.personInvites)).length).toBe(0);
  });

  it('adds nobody the second time, and records only the first', async () => {
    const file = 'email\na@example.test\nb@example.test';
    await send(IMPORT, file);
    const again = await send(IMPORT, file);

    expect(again.body).toEqual({ added: 0, existing: 2, skipped: 0 });
    const mine = (await allAudit(t)).filter((row) => row.organisationId === org);
    expect(mine.map((row) => row.action).sort()).toEqual([
      'person.created',
      'person.created',
      'person.imported',
    ]);
    expect(mine.find((row) => row.action === 'person.imported')).toMatchObject({
      actorId: admin.id,
      targetId: org,
      targetType: 'organisation',
      details: { added: '2', existing: '0' },
    });
  });

  it('adds nobody when one line cannot be used', async () => {
    const res = await send(IMPORT, 'email\nok@example.test\nnot an email');

    expect(res.status).toBe(409);
    expect(errorOf(res.body).code).toBe('conflict');
    expect((await peopleOf(org)).map((row) => row.id)).toEqual([admin.id]);
  });

  it('adds the others when asked to leave out what cannot be used', async () => {
    await seedPerson(t.db, org, { email: 'here@example.test' });
    const file = 'email,team\nok@example.test,\nbad,\nhere@example.test,\nx@example.test,Gone';

    const res = await send(`${IMPORT}?skipRefused=true`, file);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ added: 1, existing: 1, skipped: 2 });
    expect((await peopleOf(org)).map((row) => row.email).sort()).toEqual(
      [admin.email, 'here@example.test', 'ok@example.test'].sort(),
    );
  });
});

describe.each([CHECK, IMPORT])('POST %s', (path) => {
  it.each([
    ['too many bytes', 'x'.repeat(IMPORT_LIMITS.bytes + 1), 413, 'payload_too_large', undefined],
    ['no email column', 'name\nAda', 400, 'validation_failed', 'file.columns'],
    ['nothing in it', '\n', 400, 'validation_failed', 'file.empty'],
  ])('refuses a file with %s', async (_what, file, status, code, detail) => {
    const res = await send(path, file);
    expect(res.status).toBe(status);
    expect(errorOf(res.body).code).toBe(code);
    expect(errorOf(res.body).details?.[0].path).toBe(detail);
  });

  it('takes only a CSV', async () => {
    const res = await send(path, '{}', admin, 'application/json');
    expect(res.status).toBe(400);
  });

  it.each(['manager', 'author', 'auditor'] as const)(
    'is refused to someone who is %s',
    async (role) => {
      const caller = await seedPrincipal(t, org, role);
      expect((await send(path, 'email\na@example.test', caller)).status).toBe(403);
    },
  );
});

describe('who may give which role by file', () => {
  const file = (role: string) => `email,role\nx@example.test,${role}`;

  it.each(['admin', 'it_admin'] as const)('an %s gives any role but IT admin', async (role) => {
    const caller = await seedPrincipal(t, org, role);
    for (const given of ['admin', 'Creator', 'author', 'manager', 'Auditor']) {
      expect((await check(file(given), caller)).counts.new).toBe(1);
    }
    expect(reasons(await check(file('IT admin'), caller))).toEqual({ 2: 'role_not_allowed' });
    expect((await send(IMPORT, file('it_admin'), caller)).status).toBe(409);
  });

  it('someone who manages people but not roles gives none', async () => {
    const caller: Principal = { ...admin, roles: [], permissions: ['people.manage'] };
    expect(reasons(await check(file('manager'), caller))).toEqual({ 2: 'role_not_allowed' });
    expect(reasons(await check(file(''), caller))).toEqual({ 2: 'new' });
  });
});
