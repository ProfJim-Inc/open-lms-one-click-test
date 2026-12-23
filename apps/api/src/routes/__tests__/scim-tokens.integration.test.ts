import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@open-lms/db';
import { openTestDb, seedOrganisation, type OpenTestDb } from '@open-lms/db/testing';
import { loggedApp } from '../../__tests__/logged-app.js';
import { auditAbout, seedPrincipal } from '../../__tests__/people.js';
import { startSignIn, type Caller, type SignIn } from '../../__tests__/sign-in.js';
import { signedInAs } from '../../__tests__/test-app.js';
import { createApp } from '../../app.js';

const PATH = '/admin/scim/tokens';
let t: OpenTestDb;
let signIn: SignIn;
let org: string;
let admin: Caller;
let other: Caller;
let ordinary: Caller;
let server: ReturnType<typeof loggedApp>;

beforeAll(async () => {
  t = await openTestDb();
  signIn = await startSignIn(t.db);
  org = await seedOrganisation(t.db);
  admin = await signIn.caller(org, 'it_admin');
  ordinary = await signIn.caller(org, 'admin');
  other = await signIn.caller(await seedOrganisation(t.db), 'it_admin');
  server = loggedApp({ db: t.db, authenticate: signIn.authenticate });
});

afterAll(async () => {
  await signIn.idp.close();
  await t.close();
});

const as = (caller: Caller) => ({ authorization: `Bearer ${caller.token}` });
const issue = (body = {}, by = admin) =>
  request(server.app).post(PATH).set(as(by)).send(body).expect(201);
const list = (by = admin) => request(server.app).get(PATH).set(as(by)).expect(200);
const revoke = (id: string, by = admin) => request(server.app).delete(`${PATH}/${id}`).set(as(by));

describe('SCIM token administration', () => {
  it('shows the bearer once and stores only its hash, scoped to the issuing organisation', async () => {
    const created = await issue({ label: '  Directory sync  ' });
    expect(created.headers['cache-control']).toBe('no-store');
    const { id, token, createdAt } = created.body;
    const metadata = { id, label: 'Directory sync', createdAt, lastUsedAt: null, revokedAt: null };
    expect(created.body).toEqual({ ...metadata, token: expect.any(String) });
    expect(token.length).toBeGreaterThan(40);
    const digest = createHash('sha256').update(token).digest('hex');
    const [row] = await t.db.select().from(schema.scimTokens).where(eq(schema.scimTokens.id, id));
    expect(row).toEqual({
      ...metadata,
      createdAt: new Date(createdAt),
      organisationId: org,
      tokenHash: digest,
    });
    expect((await list()).body.items).toContainEqual(metadata);
    expect(await auditAbout(t, id)).toEqual([
      {
        action: 'scim_token.created',
        actorType: 'person',
        actorId: admin.userId,
        requestId: created.headers['x-request-id'],
        details: {},
      },
    ]);
    const logs = JSON.stringify(server.lines());
    expect(logs).not.toContain(token);
    expect(logs).not.toContain(digest);
    expect(logs).not.toContain('Directory sync');
  });

  it('allows multiple credentials, and revoking twice records one change with the original time', async () => {
    const first = (await issue()).body;
    const next = (await issue()).body;
    expect(first.label).toBeNull();
    expect(first.token).not.toBe(next.token);
    const deleted = await revoke(first.id).expect(204);
    const revoked = (await list()).body.items.find((row: { id: string }) => row.id === first.id);
    expect(revoked.revokedAt).toEqual(expect.any(String));
    await revoke(first.id).expect(204);
    const { items } = (await list()).body;
    expect(items).toContainEqual(revoked);
    expect(items).toContainEqual(expect.objectContaining({ id: next.id, revokedAt: null }));
    const audit = await auditAbout(t, first.id);
    expect(audit).toHaveLength(2);
    expect(audit).toContainEqual({
      action: 'scim_token.revoked',
      actorType: 'person',
      actorId: admin.userId,
      requestId: deleted.headers['x-request-id'],
      details: {},
    });
  });

  it('never lists or revokes another organisation’s credentials', async () => {
    const { id } = (await issue({}, other)).body;
    expect((await list()).body.items).not.toContainEqual(expect.objectContaining({ id }));
    await revoke(id).expect(404);
    await revoke(crypto.randomUUID()).expect(404);
    expect((await list(other)).body.items).toContainEqual(
      expect.objectContaining({ id, revokedAt: null }),
    );
    expect(await auditAbout(t, id)).toHaveLength(1);
  });

  it('requires platform.manage, and a SCIM token does not grant access to admin routes', async () => {
    const { id, token } = (await issue()).body;
    for (const method of ['get', 'post', 'delete'] as const) {
      const path = method === 'delete' ? `${PATH}/${id}` : PATH;
      await request(server.app)[method](path).expect(401);
      await request(server.app)[method](path).set('authorization', `Bearer ${token}`).expect(401);
      await request(server.app)[method](path).set(as(ordinary)).expect(403);
    }
    expect(JSON.stringify(server.lines())).not.toContain(token);
  });

  it('refuses writes when the IT admin lost their role during the request', async () => {
    const { id } = (await issue()).body;
    const stale = await seedPrincipal(t, org, 'it_admin');
    await t.db.delete(schema.roleAssignments).where(eq(schema.roleAssignments.userId, stale.id));
    const app = createApp({ db: t.db, authenticate: signedInAs(stale) });
    await request(app).post(PATH).send({}).expect(403);
    await request(app).delete(`${PATH}/${id}`).expect(403);
    expect(await auditAbout(t, id)).toHaveLength(1);
  });

  it.each([
    { label: ' ' },
    { label: 'a\0b' },
    { label: 'x'.repeat(201) },
    { organisationId: crypto.randomUUID() },
  ])('rejects invalid metadata %j', async (body) => {
    await request(server.app).post(PATH).set(as(admin)).send(body).expect(400);
  });
});

const DISCOVERY = '/scim/v2/ServiceProviderConfig';

describe('SCIM bearer authentication', () => {
  it('accepts only the right secret and updates lastUsedAt only for an accepted bearer', async () => {
    const { id, token } = (await issue()).body;
    const changed = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A');
    const wrongId = token.replace(id, crypto.randomUUID());
    const get = () => request(server.app).get(DISCOVERY);
    await get().expect(401);
    for (const header of [
      `Basic ${token}`,
      `Bearer ${admin.token}`,
      `Bearer ${changed}`,
      `Bearer ${wrongId}`,
      `Bearer ${token} extra`,
    ]) {
      const res = await get().set('authorization', header).expect(401);
      expect(res.text).not.toContain(header.split(' ')[1]);
    }
    const usage = async () =>
      (await list()).body.items.find((row: { id: string }) => row.id === id).lastUsedAt;
    expect(await usage()).toBeNull();
    const accepted = await get().set('authorization', `bearer ${token}`).expect(200);
    const line = server.lines().find((entry) => entry.reqId === accepted.headers['x-request-id']);
    expect(line).toMatchObject({ scimTokenId: id });
    expect(line).not.toHaveProperty('userId');
    const used = await usage();
    expect(used).toEqual(expect.any(String));
    const replacement = (await issue()).body;
    await revoke(id).expect(204);
    await get().set('authorization', `Bearer ${token}`).expect(401);
    expect(await usage()).toBe(used);
    await get().set('authorization', `Bearer ${replacement.token}`).expect(200);
    const logs = JSON.stringify(server.lines());
    expect(logs).not.toContain(token);
    expect(logs).not.toContain(changed);
  });
});
