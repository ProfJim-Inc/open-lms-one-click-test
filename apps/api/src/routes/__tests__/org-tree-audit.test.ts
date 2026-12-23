import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { AuditEventsPage, OrgUnit } from '@open-lms/contracts';
import { openTestDb, seedOrganisation, seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import { seedPrincipal } from '../../__tests__/people.js';
import { signedInAs } from '../../__tests__/test-app.js';
import { createApp } from '../../app.js';

let t: OpenTestDb;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

it('every change to the tree, its people and its roles shows in the audit log', async () => {
  const org = await seedOrganisation(t.db);
  const admin = await seedPrincipal(t, org, 'admin');
  const ada = await seedPerson(t.db, org, { displayName: 'Ada', status: 'active' });
  const app = createApp({ db: t.db, authenticate: signedInAs(admin) });
  const send = (method: 'post' | 'patch' | 'put' | 'delete', path: string, id: string) =>
    request(app)[method](`/org-units${path}`).set('x-request-id', id);

  const made = await send('post', '', 'r-created').send({ name: 'Sales', kind: 'team' });
  const unit = OrgUnit.parse(made.body).id;
  await send('patch', `/${unit}`, 'r-updated').send({ name: 'Field sales' }).expect(200);
  await send('put', `/${unit}/members/${ada}`, 'r-placed').expect(200);
  await send('put', `/${unit}/roles/manager/people/${ada}`, 'r-given').expect(200);
  await send('delete', `/${unit}/roles/manager/people/${ada}`, 'r-removed').expect(200);
  await send('delete', `/${unit}/members/${ada}`, 'r-out').expect(200);
  const during = await request(app).get('/audit-events').query({ action: 'unit.updated' });
  await send('delete', `/${unit}`, 'r-deleted').expect(204);

  const res = await request(app).get('/audit-events').expect(200);

  const { items } = AuditEventsPage.parse(res.body);
  expect(items.map((item) => item.actor?.id)).toEqual(items.map(() => admin.id));
  expect(
    items
      .map(({ action, subject, details, requestId }) => [action, subject.name, details, requestId])
      .reverse(),
  ).toEqual([
    ['unit.created', 'Field sales', {}, 'r-created'],
    ['unit.updated', 'Field sales', { changed: ['name'] }, 'r-updated'],
    ['unit.member_added', 'Ada', { unitId: unit }, 'r-placed'],
    ['unit.role_given', 'Ada', { unitId: unit, role: 'manager' }, 'r-given'],
    ['unit.role_removed', 'Ada', { unitId: unit, role: 'manager' }, 'r-removed'],
    ['unit.member_removed', 'Ada', { unitId: unit }, 'r-out'],
    ['unit.deleted', 'Field sales', { name: 'Field sales' }, 'r-deleted'],
  ]);
  expect(AuditEventsPage.parse(during.body).items[0].subject).toEqual({
    type: 'unit',
    id: unit,
    name: 'Field sales',
    status: 'active',
  });
});
