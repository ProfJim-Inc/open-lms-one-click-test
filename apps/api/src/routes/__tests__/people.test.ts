import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, PeoplePage, Person } from '@open-lms/contracts';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { type Principal } from '../../auth/principal.js';
import {
  allAudit,
  as,
  auditAbout,
  giveRoleRow,
  personRow,
  seedPrincipal,
  seedSignedIn,
} from '../../__tests__/people.js';
import { encodeCursor } from '../../people/cursor.js';

let t: OpenTestDb;
let org: string;
let other: string;
let admin: Principal;
let manager: Principal;
let author: Principal;
let stranger: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  other = await seedOrganisation(t.db);
  admin = await seedPrincipal(t, org, 'admin');
  manager = await seedPrincipal(t, org, 'manager');
  author = await seedPrincipal(t, org, 'author');
  stranger = await seedPerson(t.db, other, {
    displayName: 'Stranger Elsewhere',
    email: 'stranger@elsewhere.test',
  });
});

afterAll(async () => {
  await t.close();
});

const codeOf = (body: unknown) => ErrorBody.parse(body).error.code;
const detailPaths = (body: unknown) =>
  ErrorBody.parse(body).error.details?.map((detail) => detail.path);

describe('GET /people', () => {
  let listOrg: string;
  let reader: Principal;
  const NAMES = ['Ada Lovelace', 'Alan Turing', 'Grace Hopper', 'Mina Rees'];

  beforeAll(async () => {
    listOrg = await seedOrganisation(t.db);
    reader = await seedPrincipal(t, listOrg, 'manager');
    for (const displayName of NAMES) {
      await seedPerson(t.db, listOrg, { displayName });
    }
  });

  const list = (query: Record<string, string> = {}) => as(t, reader).get('/people').query(query);
  const namesOf = (body: unknown) => PeoplePage.parse(body).items.map((p) => p.displayName);

  it('lists the people of the caller organisation in name order, in the contract shape', async () => {
    const res = await list();
    expect(res.status).toBe(200);
    expect(namesOf(res.body)).toEqual([
      ...NAMES.slice(0, 2),
      reader.displayName,
      ...NAMES.slice(2),
    ]);
    expect(PeoplePage.parse(res.body)).toEqual(res.body);
    expect(res.body.nextCursor).toBeNull();
  });

  it('never lists a person of another organisation', async () => {
    const res = await list({ q: 'stranger' });
    expect(namesOf(res.body)).toEqual([]);
  });

  it('never sends the sign-in id', async () => {
    const res = await list();
    expect(JSON.stringify(res.body)).not.toMatch(/subject-|externalId/);
  });

  it('walks every person once across pages by following nextCursor', async () => {
    const seen: (string | null)[] = [];
    let cursor: string | null = null;
    do {
      const res = await list({ limit: '2', ...(cursor ? { cursor } : {}) });
      expect(res.body.items.length).toBeLessThanOrEqual(2);
      seen.push(...namesOf(res.body));
      cursor = PeoplePage.parse(res.body).nextCursor;
    } while (cursor);
    expect(seen).toEqual([...NAMES.slice(0, 2), reader.displayName, ...NAMES.slice(2)]);
  });

  it('searches by part of a name or an email', async () => {
    expect(namesOf((await list({ q: 'turing' })).body)).toEqual(['Alan Turing']);
    expect(namesOf((await list({ q: reader.email.toUpperCase() })).body)).toEqual([
      reader.displayName,
    ]);
  });

  it('filters by status and by role', async () => {
    expect(namesOf((await list({ status: 'active' })).body)).toEqual([reader.displayName]);
    expect(namesOf((await list({ role: 'manager' })).body)).toEqual([reader.displayName]);
    expect(namesOf((await list({ role: 'it_admin' })).body)).toEqual([]);
  });

  it.each([
    ['a page larger than 100', { limit: '101' }, 'query.limit'],
    ['a page of none', { limit: '0' }, 'query.limit'],
    ['a role outside the list', { role: 'superuser' }, 'query.role'],
    ['a status outside the list', { status: 'gone' }, 'query.status'],
    ['a search holding a NUL', { q: 'a\u0000b' }, 'query.q'],
    ['a search longer than 100 characters', { q: 'a'.repeat(101) }, 'query.q'],
    ['a cursor it did not hand out', { cursor: 'not-a-cursor' }, 'query.cursor'],
  ])('answers 400 for %s', async (_what, query, path) => {
    const res = await list(query);
    expect(res.status).toBe(400);
    expect(codeOf(res.body)).toBe('validation_failed');
    expect(detailPaths(res.body)).toEqual([path]);
  });

  it('takes a page of 100, the largest', async () => {
    expect((await list({ limit: '100' })).status).toBe(200);
  });

  it('reads a cursor made from a person of another organisation as a position only', async () => {
    const forged = encodeCursor({ sortName: '', id: stranger });
    const res = await list({ cursor: forged });
    expect(res.status).toBe(200);
    expect(namesOf(res.body)).toEqual([
      ...NAMES.slice(0, 2),
      reader.displayName,
      ...NAMES.slice(2),
    ]);
  });

  it('is refused to someone who may not read people', async () => {
    const res = await as(t, author).get('/people');
    expect(res.status).toBe(403);
    expect(codeOf(res.body)).toBe('forbidden');
  });
});

describe('GET /people/:id', () => {
  it('answers the person with their roles and who gave each', async () => {
    const id = await seedPerson(t.db, org, { displayName: 'Ada', email: 'ada-one@example.test' });
    await giveRoleRow(t, org, id, 'author');
    await giveRoleRow(t, org, id, 'author', 'scim');

    const res = await as(t, manager).get(`/people/${id}`);

    expect(res.status).toBe(200);
    expect(Person.parse(res.body)).toEqual(res.body);
    expect(res.body).toMatchObject({
      id,
      email: 'ada-one@example.test',
      displayName: 'Ada',
      status: 'invited',
      hasSignedIn: false,
      source: 'manual',
      roles: [{ role: 'author', sources: ['manual', 'scim'] }],
      deactivatedAt: null,
    });
  });

  it.each([
    ['in another organisation', () => stranger],
    ['nobody has', () => crypto.randomUUID()],
  ])('answers 404 for an id %s', async (_what, id) => {
    const res = await as(t, manager).get(`/people/${id()}`);
    expect(res.status).toBe(404);
    expect(codeOf(res.body)).toBe('not_found');
    expect(JSON.stringify(res.body)).not.toContain('elsewhere');
  });

  it('answers 400 for an id that is not a uuid', async () => {
    const res = await as(t, manager).get('/people/me');
    expect(res.status).toBe(400);
    expect(detailPaths(res.body)).toEqual(['params.id']);
  });

  it('finds the person when the id is written in upper case', async () => {
    const res = await as(t, manager).get(`/people/${manager.id.toUpperCase()}`);
    expect(res.body).toMatchObject({ id: manager.id });
  });

  it('is refused to someone who may not read people', async () => {
    expect((await as(t, author).get(`/people/${author.id}`)).status).toBe(403);
  });
});

describe('POST /people', () => {
  const add = (body: object, by = admin) => as(t, by).post('/people').send(body);

  it('adds a person who has not signed in yet and answers 201 with them', async () => {
    const res = await add({ email: ' New.Person@Example.test ', displayName: ' New Person ' });

    expect(res.status).toBe(201);
    expect(Person.parse(res.body)).toEqual(res.body);
    expect(res.body).toMatchObject({
      email: 'new.person@example.test',
      displayName: 'New Person',
      status: 'invited',
      hasSignedIn: false,
      source: 'manual',
      roles: [],
    });
    expect(await personRow(t, res.body.id)).toMatchObject({ organisationId: org });
  });

  it('writes the audit record under the id of the request', async () => {
    const res = await add({ email: 'audited@example.test', displayName: 'Audited' });
    expect(await auditAbout(t, res.body.id)).toEqual([
      {
        action: 'person.created',
        actorType: 'person',
        actorId: admin.id,
        details: {},
        requestId: res.headers['x-request-id'],
      },
    ]);
  });

  it.each(['twice@example.test', 'TWICE@Example.Test'])(
    'answers 409 for %s when the organisation already has that email',
    async (email) => {
      await add({ email: 'twice@example.test', displayName: 'First' });

      const res = await add({ email, displayName: 'Second' });

      expect(res.status).toBe(409);
      expect(codeOf(res.body)).toBe('conflict');
      expect(JSON.stringify(res.body).toLowerCase()).not.toContain('twice@');
    },
  );

  it('adds an email that only another organisation has', async () => {
    const res = await add({ email: 'stranger@elsewhere.test', displayName: 'Same address' });
    expect(res.status).toBe(201);
  });

  it.each([
    ['a missing name', { email: 'a@example.test' }, ['body.displayName']],
    [
      'a name of 201 characters',
      { email: 'a@example.test', displayName: 'a'.repeat(201) },
      ['body.displayName'],
    ],
    [
      'a name with a NUL',
      { email: 'a@example.test', displayName: 'A\u0000' },
      ['body.displayName'],
    ],
    ['a bad email', { email: 'nope', displayName: 'A' }, ['body.email']],
    [
      'an email of 255 characters',
      { email: `${'a'.repeat(242)}@example.test`, displayName: 'A' },
      ['body.email'],
    ],
    [
      'a field it does not know',
      { email: 'a@example.test', displayName: 'A', roles: ['admin'] },
      ['body'],
    ],
  ])('answers 400 for %s and adds nobody', async (_what, body, paths) => {
    const before = (await allAudit(t)).length;
    const res = await add(body);
    expect(res.status).toBe(400);
    expect(detailPaths(res.body)).toEqual(paths);
    expect(await allAudit(t)).toHaveLength(before);
  });

  it('is refused to someone who may only read people', async () => {
    const res = await add({ email: 'by-manager@example.test', displayName: 'No' }, manager);
    expect(res.status).toBe(403);
  });

  it('is refused to a caller who was deactivated after their request began', async () => {
    const gone = await seedPrincipal(t, org, 'admin');
    await as(t, admin).post(`/people/${gone.id}/deactivate`);

    const res = await add({ email: 'by-gone@example.test', displayName: 'No' }, gone);

    expect(res.status).toBe(403);
    expect(codeOf(res.body)).toBe('forbidden');
  });
});

describe('PATCH /people/:id', () => {
  const change = (id: string, body: object, by = admin) =>
    as(t, by).patch(`/people/${id}`).send(body);
  const invited = (overrides = {}) =>
    seedPerson(t.db, org, { displayName: 'Before', ...overrides });

  it('changes the display name and records which field changed', async () => {
    const id = await invited();

    const res = await change(id, { displayName: 'After' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, displayName: 'After' });
    expect(await auditAbout(t, id)).toEqual([
      {
        action: 'person.updated',
        actorType: 'person',
        actorId: admin.id,
        details: { changed: ['displayName'] },
        requestId: res.headers['x-request-id'],
      },
    ]);
  });

  it('changes the email of a person who has never signed in', async () => {
    const id = await invited({ email: 'typo@example.test' });
    const res = await change(id, { email: 'Fixed@Example.test' });
    expect(res.body).toMatchObject({ email: 'fixed@example.test' });
    expect(JSON.stringify(await auditAbout(t, id))).not.toContain('@');
  });

  it('answers 409 for a new email once the person has signed in', async () => {
    const id = await seedSignedIn(t, org, { email: 'here@example.test' });
    const res = await change(id, { email: 'moved@example.test' });
    expect(res.status).toBe(409);
    expect(codeOf(res.body)).toBe('conflict');
    expect(await personRow(t, id)).toMatchObject({ email: 'here@example.test' });
  });

  it('answers 409 for an email someone else in the organisation has', async () => {
    await invited({ email: 'held@example.test' });
    const id = await invited({ email: 'mine@example.test' });
    const res = await change(id, { email: 'held@example.test' });
    expect(res.status).toBe(409);
    expect(await personRow(t, id)).toMatchObject({ email: 'mine@example.test' });
  });

  it('changes and records nothing when sent what is already stored', async () => {
    const id = await invited();
    const res = await change(id, { displayName: 'Before' });
    expect(res.status).toBe(200);
    expect(await auditAbout(t, id)).toEqual([]);
  });

  it('answers 404 for an id in another organisation and changes nothing there', async () => {
    const res = await change(stranger, { displayName: 'Taken over' });
    expect(res.status).toBe(404);
    expect(await personRow(t, stranger)).toMatchObject({ displayName: 'Stranger Elsewhere' });
    expect(await auditAbout(t, stranger)).toEqual([]);
  });

  it('refuses an admin changing the email of an IT admin who has not signed in yet', async () => {
    const itAdmin = await invited({ email: 'first-admin@example.test' });
    await giveRoleRow(t, org, itAdmin, 'it_admin', 'bootstrap');

    const res = await change(itAdmin, { email: 'mine-now@example.test' });

    expect(res.status).toBe(403);
    expect(codeOf(res.body)).toBe('forbidden');
    expect(await personRow(t, itAdmin)).toMatchObject({ email: 'first-admin@example.test' });
  });

  it.each([
    ['nothing to change', {}, ['body']],
    ['a field that cannot be changed here', { status: 'active' }, ['body']],
    ['an empty name', { displayName: ' ' }, ['body.displayName']],
  ])('answers 400 for %s', async (_what, body, paths) => {
    const res = await change(await invited(), body);
    expect(res.status).toBe(400);
    expect([...new Set(detailPaths(res.body))]).toEqual(paths);
  });

  it('is refused to someone who may only read people', async () => {
    const id = await invited();
    expect((await change(id, { displayName: 'No' }, manager)).status).toBe(403);
    expect(await personRow(t, id)).toMatchObject({ displayName: 'Before' });
  });
});
