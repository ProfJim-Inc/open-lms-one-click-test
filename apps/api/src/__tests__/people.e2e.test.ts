import { type Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, PeoplePage, Person } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import {
  AUDIENCE,
  ISSUER,
  startIdentityProvider,
  type FakeIdentityProvider,
} from './identity-provider.js';
import { allAudit, giveRoleRow, seedSignedIn } from './people.js';
import { createApp } from '../app.js';
import { createAuthenticate } from '../auth/authenticate.js';
import { loadPrincipal } from '../auth/principal.js';
import { createTokenVerifier } from '../auth/token.js';
import { ensureFirstAdmin } from '../first-admin.js';

// The whole app, a token signed by a real key, and the real tables: one walk through every route.
describe('the people API with a real signed token', () => {
  let idp: FakeIdentityProvider;
  let t: OpenTestDb;
  let server: Express;
  let owner: string;
  let mina: string;
  let outsider: string;
  let minaId: string;
  let ownerId: string;

  const call = (token: string) => {
    const authorised = <T extends request.Test>(test: T): T =>
      test.set('authorization', `Bearer ${token}`);
    return {
      get: (path: string) => authorised(request(server).get(path)),
      post: (path: string, body?: object) => authorised(request(server).post(path)).send(body),
      patch: (path: string, body: object) => authorised(request(server).patch(path)).send(body),
      put: (path: string) => authorised(request(server).put(path)),
      delete: (path: string) => authorised(request(server).delete(path)),
    };
  };
  const actions = async () => (await allAudit(t)).map((event) => event.action);

  beforeAll(async () => {
    idp = await startIdentityProvider();
    t = await openTestDb();
    const verify = createTokenVerifier({
      issuer: ISSUER,
      jwksUrl: idp.jwksUrl,
      audience: AUDIENCE,
    });
    const authenticate = createAuthenticate(verify, (claims) => loadPrincipal(t.db, claims));
    server = createApp({ db: t.db, authenticate });

    await ensureFirstAdmin(t.db, { BOOTSTRAP_ADMIN_EMAIL: 'owner@example.test' }, () => undefined);
    owner = await idp.token({ sub: 'owner-subject', email: 'owner@example.test' });
    mina = await idp.token({ sub: 'mina-subject', email: 'mina@example.test' });
    ownerId = (await call(owner).get('/me')).body.id;

    const elsewhere = await seedOrganisation(t.db);
    const outsiderId = await seedSignedIn(t, elsewhere, { externalId: 'outsider-subject' });
    await giveRoleRow(t, elsewhere, outsiderId, 'it_admin');
    outsider = await idp.token({ sub: 'outsider-subject', email: 'outsider@example.test' });
  });

  afterAll(async () => {
    await idp.close();
    await t.close();
  });

  it('asks to sign in when there is no token', async () => {
    const res = await request(server).get('/people');
    expect(res.status).toBe(401);
    expect(ErrorBody.parse(res.body).error.code).toBe('unauthenticated');
  });

  it('POST /people adds a person before they sign in', async () => {
    const res = await call(owner).post('/people', {
      email: 'Mina@Example.test',
      displayName: 'Mina Rees',
    });

    expect(res.status).toBe(201);
    expect(Person.parse(res.body)).toMatchObject({
      email: 'mina@example.test',
      status: 'invited',
      hasSignedIn: false,
    });
    minaId = res.body.id;
    const [event] = await allAudit(t);
    expect(event).toMatchObject({
      action: 'person.created',
      actorId: ownerId,
      targetType: 'person',
      targetId: minaId,
      requestId: res.headers['x-request-id'],
    });
  });

  it('GET /people lists the organisation', async () => {
    const res = await call(owner).get('/people?limit=10');
    expect(res.status).toBe(200);
    expect(PeoplePage.parse(res.body).items.map((person) => person.email)).toEqual([
      'mina@example.test',
      'owner@example.test',
    ]);
  });

  it('GET /people/:id answers one person', async () => {
    const res = await call(owner).get(`/people/${minaId}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: minaId, displayName: 'Mina Rees', roles: [] });
  });

  it('PATCH /people/:id changes the name', async () => {
    const res = await call(owner).patch(`/people/${minaId}`, { displayName: 'Mina S. Rees' });
    expect(res.status).toBe(200);
    expect(res.body.displayName).toBe('Mina S. Rees');
  });

  it('PUT /people/:id/roles/:role gives a role, which the person has at their first sign-in', async () => {
    const res = await call(owner).put(`/people/${minaId}/roles/admin`);
    expect(res.status).toBe(200);
    expect(res.body.roles).toEqual([{ role: 'admin', sources: ['manual'] }]);

    const me = await call(mina).get('/me');
    expect(me.body).toMatchObject({ id: minaId, roles: ['admin'] });
    expect((await call(owner).get(`/people/${minaId}`)).body).toMatchObject({
      status: 'active',
      hasSignedIn: true,
    });
  });

  it('refuses the new admin what only an IT admin may do', async () => {
    expect((await call(mina).put(`/people/${minaId}/roles/it_admin`)).status).toBe(403);
    expect((await call(mina).post(`/people/${ownerId}/deactivate`)).status).toBe(403);
    expect((await call(mina).patch(`/people/${ownerId}`, { displayName: 'Mine' })).status).toBe(
      403,
    );
  });

  it('answers 404 to a signed-in admin of another organisation, on every route', async () => {
    const theirs = call(outsider);
    const answers = await Promise.all([
      theirs.get(`/people/${minaId}`),
      theirs.patch(`/people/${minaId}`, { displayName: 'Reached' }),
      theirs.post(`/people/${minaId}/deactivate`),
      theirs.post(`/people/${minaId}/reactivate`),
      theirs.put(`/people/${minaId}/roles/author`),
      theirs.delete(`/people/${minaId}/roles/admin`),
    ]);
    expect(answers.map((res) => res.status)).toEqual([404, 404, 404, 404, 404, 404]);
    const list = await theirs.get('/people');
    expect(list.body.items.map((person: Person) => person.id)).not.toContain(minaId);
    expect((await call(owner).get(`/people/${minaId}`)).body).toMatchObject({
      displayName: 'Mina S. Rees',
      status: 'active',
      roles: [{ role: 'admin', sources: ['manual'] }],
    });
  });

  it('DELETE /people/:id/roles/:role takes the role back', async () => {
    const res = await call(owner).delete(`/people/${minaId}/roles/admin`);
    expect(res.status).toBe(200);
    expect(res.body.roles).toEqual([]);
    expect((await call(mina).get('/people')).status).toBe(403);
  });

  it('POST /people/:id/deactivate stops the person at once', async () => {
    const res = await call(owner).post(`/people/${minaId}/deactivate`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('deactivated');

    const me = await call(mina).get('/me');
    expect(me.status).toBe(403);
    expect(ErrorBody.parse(me.body).error.code).toBe('deactivated');
  });

  it('POST /people/:id/reactivate lets them in again as active', async () => {
    const res = await call(owner).post(`/people/${minaId}/reactivate`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'active', deactivatedAt: null });
    expect((await call(mina).get('/me')).status).toBe(200);
  });

  it('keeps the first admin from deactivating themselves or dropping the IT admin role', async () => {
    expect((await call(owner).post(`/people/${ownerId}/deactivate`)).status).toBe(403);
    // The first setup gave the role, not a person by hand, so there is no row of theirs to remove.
    const res = await call(owner).delete(`/people/${ownerId}/roles/it_admin`);
    expect(res.body.roles).toEqual([{ role: 'it_admin', sources: ['bootstrap'] }]);
  });

  it('left one audit record for each change and none for what was refused', async () => {
    expect(await actions()).toEqual([
      'person.created',
      'person.updated',
      'role.given',
      'role.removed',
      'person.deactivated',
      'person.reactivated',
    ]);
    const events = await allAudit(t);
    expect(new Set(events.map((event) => event.actorId))).toEqual(new Set([ownerId]));
    expect(new Set(events.map((event) => event.requestId)).size).toBe(events.length);
    expect(JSON.stringify(events.map((event) => event.details))).not.toContain('@');
    expect(await t.db.select().from(schema.auditEvents)).toHaveLength(6);
  });
});
