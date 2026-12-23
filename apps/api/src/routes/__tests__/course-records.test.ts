import { AuditEventsPage, Course } from '@open-lms/contracts';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { openWorld, type World } from '../../__tests__/world.js';

let w: World;

beforeAll(async () => {
  w = await openWorld();
});

afterAll(async () => {
  await w.close();
});

it('keeps on record who made, changed, published, unpublished and deleted a course', async () => {
  const author = await w.actor(['author']);
  const body = { title: 'Fire safety', content: { kind: 'link', url: 'https://example.test/a' } };
  const { id } = Course.parse((await author.call('post', '/courses', body)).body);
  await author.call('patch', `/courses/${id}`, { title: 'Fire drill', description: 'Every May' });
  await author.call('post', `/courses/${id}/publish`);
  await author.call('post', `/courses/${id}/unpublish`);
  expect((await author.call('delete', `/courses/${id}`)).status).toBe(200);

  const admin = await w.actor(['it_admin']);
  const page = await admin.call('get', `/audit-events?subjectType=course&subjectId=${id}`);
  const records = AuditEventsPage.parse(page.body).items;

  expect(records.map(({ action, details }) => [action, details])).toEqual([
    ['course.deleted', { name: 'Fire drill' }],
    ['course.unpublished', {}],
    ['course.published', {}],
    ['course.updated', { changed: ['title', 'description'] }],
    ['course.created', {}],
  ]);
  for (const { actor, subject } of records) {
    expect(actor?.id).toBe(author.id);
    expect(subject).toMatchObject({ type: 'course', id, name: 'Fire drill', status: 'deleted' });
  }
});
