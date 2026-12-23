import { type Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@open-lms/db';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { startSignIn, type SignIn } from '../../__tests__/sign-in.js';
import { createApp } from '../../app.js';

let t: OpenTestDb;
let signIn: SignIn;
let app: Express;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  signIn = await startSignIn(t.db);
  app = createApp({ db: t.db, authenticate: signIn.authenticate });
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await signIn.idp.close();
  await t.close();
});

async function mapGroup(groupPath: string, role: string, orgUnitId?: string, organisationId = org) {
  const [mapping] = await t.db
    .insert(schema.groupRoleMappings)
    .values({ organisationId, groupPath, role, orgUnitId })
    .returning();
  return mapping.id;
}

async function account() {
  const sub = crypto.randomUUID();
  const email = `${sub}@example.test`;
  const userId = await seedPerson(t.db, org, { email });
  const get = async (groups?: unknown, path = '/me') => {
    const token = await signIn.idp.token({ sub, email, groups });
    return request(app).get(path).set('authorization', `Bearer ${token}`);
  };
  const grants = () =>
    t.db.query.roleAssignments.findMany({ where: (row, { eq }) => eq(row.userId, userId) });
  return { userId, get, grants };
}

describe('group paths in a signed access token', () => {
  it('grants and withdraws a school role without matching another school or a local path', async () => {
    const admin = await signIn.caller(org, 'admin');
    await request(app)
      .post('/admin/group-role-mappings')
      .set('authorization', `Bearer ${admin.token}`)
      .send({ groupPath: 'saml:north:Science', role: 'author' })
      .expect(201);
    await mapGroup('/Admins', 'admin');
    await mapGroup('saml:south:Science', 'manager');
    const sub = crypto.randomUUID();
    await seedPerson(t.db, org, { externalId: sub, status: 'active' });
    const memberships = { north: ['Science', '/Admins'], south: ['Science'] };
    const roles = async (saml_idp?: string, saml_groups = memberships) => {
      const auth = `Bearer ${await signIn.idp.token({ sub, saml_idp, saml_groups })}`;
      return (await request(app).get('/me').set('authorization', auth).expect(200)).body.roles;
    };
    expect(await roles('north')).toEqual(['author']);
    expect(await roles('north', { ...memberships, north: ['/Admins'] })).toEqual([]);
    expect(await roles('south')).toEqual(['manager']);
    expect(await roles()).toEqual([]);
  });

  it('adds a role on first sign-in, keeps its row on repeat and removes it on a new token', async () => {
    const { userId, get, grants } = await account();
    const mapping = await mapGroup('/Learning/Editors', 'author');
    await t.db
      .insert(schema.roleAssignments)
      .values({ organisationId: org, userId, role: 'manager' });
    const groups = ['/Learning/Editors', '/Learning/Editors'];

    const first = await get(groups);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({
      id: userId,
      roles: ['author', 'manager'],
      permissions: ['people.read', 'courses.manage', 'progress.read'],
    });
    expect(first.body).not.toHaveProperty('groups');
    const rows = await grants();
    expect(rows).toHaveLength(2);
    expect(rows).toContainEqual(
      expect.objectContaining({ role: 'author', source: `idp-group:${mapping}` }),
    );
    expect((await get(groups)).body).toEqual(first.body);
    expect(await grants()).toEqual(rows);

    expect((await get(['/Unknown'])).body).toMatchObject({
      roles: ['manager'],
      permissions: ['people.read', 'progress.read'],
    });
    expect(await grants()).toMatchObject([{ role: 'manager', source: 'manual' }]);
  });

  it('applies all mappings for a path and picks up admin edits on the next request', async () => {
    const path = '/admin/group-role-mappings';
    const admin = await signIn.caller(org, 'admin');
    const auth = `Bearer ${admin.token}`;
    const groupPath = '/Training/Coordinators';
    const orgUnitId = await seedUnit(t.db, org);
    const create = (role: string) =>
      request(app).post(path).set('authorization', auth).send({ groupPath, role }).expect(201);
    const { body } = await create('manager');
    await create('author');
    const { get } = await account();
    expect((await get([groupPath])).body.roles).toEqual(['author', 'manager']);

    const url = `${path}/${body.id}`;
    await request(app).patch(url).set('authorization', auth).send({ orgUnitId }).expect(200);
    expect((await get([groupPath])).body).toMatchObject({
      roles: ['author'],
      unitRoles: [{ orgUnitId, role: 'manager' }],
    });
    await request(app).delete(url).set('authorization', auth).expect(204);
    const after = await get([groupPath]);
    expect(after.body.roles).toEqual(['author']);
    expect(after.body).not.toHaveProperty('unitRoles');
  });

  it('tracks two groups and a direct grant for the same role independently', async () => {
    const { userId, get, grants } = await account();
    await mapGroup('/East', 'admin');
    const west = await mapGroup('/West', 'admin');
    await t.db
      .insert(schema.roleAssignments)
      .values({ organisationId: org, userId, role: 'admin' });

    expect((await get(['/East', '/West'])).body.roles).toEqual(['admin']);
    expect(await grants()).toHaveLength(3);
    expect((await get(['/West'])).body.roles).toEqual(['admin']);
    expect((await grants()).map((row) => row.source).sort()).toEqual([
      `idp-group:${west}`,
      'manual',
    ]);
    expect((await get([])).body.roles).toEqual(['admin']);
    expect(await grants()).toMatchObject([{ source: 'manual' }]);
  });

  it('grants access only to the mapped unit and descendants and keeps direct unit grants', async () => {
    const { userId, get, grants } = await account();
    const unit = await seedUnit(t.db, org);
    const child = await seedUnit(t.db, org, { parentId: unit });
    const other = await seedUnit(t.db, org);
    await mapGroup('/Team/Leads', 'manager', unit);
    const groups = ['/Team/Leads'];

    expect((await get(groups)).body).toMatchObject({
      roles: [],
      permissions: [],
      unitRoles: [
        { orgUnitId: unit, role: 'manager', permissions: ['people.read', 'progress.read'] },
      ],
    });
    expect((await get(groups, `/org-units/${child}`)).status).toBe(200);
    expect((await get(groups, `/org-units/${other}`)).status).toBe(404);
    expect((await get(undefined, `/org-units/${child}`)).status).toBe(403);
    expect(await grants()).toEqual([]);

    await get(groups);
    await t.db
      .insert(schema.roleAssignments)
      .values({ organisationId: org, userId, orgUnitId: unit, role: 'manager' });
    expect((await get([])).body.unitRoles).toHaveLength(1);
    expect(await grants()).toMatchObject([{ orgUnitId: unit, source: 'manual' }]);
  });

  it('matches exact paths in this organisation only and ignores unknown groups', async () => {
    const { get, grants } = await account();
    await mapGroup('/Training/Leads', 'admin');
    await mapGroup('/Outside', 'admin', undefined, await seedOrganisation(t.db));
    const groups = ['/training/leads', '/Leads', '/Training/Leads/More', '/Outside', '/Unknown'];
    expect((await get(groups)).body).toMatchObject({ roles: [], permissions: [] });
    expect(await grants()).toEqual([]);
  });

  it('guards deliberate removal of the last admin grants but still follows membership loss', async () => {
    const organisationId = await seedOrganisation(t.db);
    const sub = crypto.randomUUID();
    const userId = await seedPerson(t.db, organisationId, { externalId: sub, status: 'active' });
    const groupPath = '/Operators';
    const id = await mapGroup(groupPath, 'it_admin', undefined, organisationId);
    const url = `/admin/group-role-mappings/${id}`;
    const auth = `Bearer ${await signIn.idp.token({ sub, groups: [groupPath] })}`;
    const asAdmin = () => request(app).delete(url).set('authorization', auth);

    // This mapping is the caller's only way to manage roles.
    await asAdmin().expect(403);
    await t.db.insert(schema.roleAssignments).values({ organisationId, userId, role: 'admin' });
    // Both IT admins would lose their role together.
    const other = crypto.randomUUID();
    await seedPerson(t.db, organisationId, { externalId: other, status: 'active' });
    const otherToken = await signIn.idp.token({ sub: other, groups: [groupPath] });
    await request(app).get('/me').set('authorization', `Bearer ${otherToken}`).expect(200);
    await request(app).patch(url).set('authorization', auth).send({ role: 'author' }).expect(409);
    await asAdmin().expect(409);

    const withoutGroup = await signIn.idp.token({ sub });
    const me = await request(app)
      .get('/me')
      .set('authorization', `Bearer ${withoutGroup}`)
      .expect(200);
    expect(me.body.roles).toEqual(['admin']);
    await request(app).delete(url).set('authorization', `Bearer ${withoutGroup}`).expect(403);
    await t.db.insert(schema.roleAssignments).values({ organisationId, userId, role: 'it_admin' });
    await asAdmin().expect(204);
  });

  it('does not give a role to a deactivated account', async () => {
    const sub = crypto.randomUUID();
    const id = await seedPerson(t.db, org, {
      externalId: sub,
      status: 'deactivated',
      deactivatedAt: new Date(),
    });
    await mapGroup('/Inactive', 'admin');
    const token = await signIn.idp.token({ sub, groups: ['/Inactive'] });
    const response = await request(app).get('/me').set('authorization', `Bearer ${token}`);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('deactivated');
    expect(
      await t.db.query.roleAssignments.findMany({ where: (row, { eq }) => eq(row.userId, id) }),
    ).toEqual([]);
  });
});
