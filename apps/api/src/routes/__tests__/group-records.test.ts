import { afterAll, beforeAll, expect, it } from 'vitest';
import { AuditEventsPage, Group } from '@open-lms/contracts';
import { seedPerson } from '@open-lms/db/testing';
import { openWorld, type World } from '../../__tests__/world.js';

let w: World;

beforeAll(async () => {
  w = await openWorld();
});

afterAll(async () => {
  await w.close();
});

it('keeps on record who made, changed and deleted a group, and who was in it', async () => {
  const admin = await w.actor(['admin']);
  const auditor = await w.actor(['auditor']);
  const ada = await seedPerson(w.db, w.org, { displayName: 'Ada', status: 'active' });
  const recordsAbout = async (type: string, id: string) => {
    const page = await auditor.call('get', `/audit-events?subjectType=${type}&subjectId=${id}`);
    return AuditEventsPage.parse(page.body).items;
  };

  const { id } = Group.parse((await admin.call('post', '/groups', { name: 'Wardens' })).body);
  await admin.call('patch', `/groups/${id}`, { name: 'Fire wardens' });
  await admin.call('post', `/groups/${id}/members/add`, { personIds: [ada] });
  await admin.call('post', `/groups/${id}/members/remove`, { personIds: [ada] });
  const during = await recordsAbout('person', ada);
  expect((await admin.call('delete', `/groups/${id}`)).status).toBe(204);

  const place = { type: 'group', id, name: 'Fire wardens' };
  expect(during.map(({ action, within }) => [action, within])).toEqual([
    ['group.person_removed', { ...place, status: 'active' }],
    ['group.person_added', { ...place, status: 'active' }],
  ]);
  expect((await recordsAbout('person', ada))[0].within).toEqual({ ...place, status: 'deleted' });
  const about = await recordsAbout('group', id);
  expect(about.map(({ action, details }) => [action, details])).toEqual([
    ['group.deleted', { name: 'Fire wardens', members: '0' }],
    ['group.members_removed', { people: '1' }],
    ['group.members_added', { people: '1' }],
    ['group.updated', { changed: ['name'] }],
    ['group.created', {}],
  ]);
  for (const { actor, subject, requestId } of about) {
    expect(actor?.id).toBe(admin.id);
    expect(subject).toEqual({ ...place, status: 'deleted' });
    expect(requestId).not.toBeNull();
  }
});
