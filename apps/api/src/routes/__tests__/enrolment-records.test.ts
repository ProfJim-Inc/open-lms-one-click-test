import { afterAll, beforeAll, expect, it } from 'vitest';
import { AuditEventsPage } from '@open-lms/contracts';
import { seedCourse, seedPerson } from '@open-lms/db/testing';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

let w: World;
let admin: Actor;
let auditor: Actor;

beforeAll(async () => {
  w = await openWorld();
  admin = await w.actor(['admin']);
  auditor = await w.actor(['auditor']);
});

afterAll(async () => {
  await w.close();
});

const recordsAbout = async (person: string) => {
  const page = await auditor.call('get', `/audit-events?subjectType=person&subjectId=${person}`);
  return AuditEventsPage.parse(page.body).items;
};

it('keeps on record who enrolled each person, and who took it back', async () => {
  const course = await seedCourse(w.db, w.org, { title: 'Fire safety' });
  const people = [
    await seedPerson(w.db, w.org, { displayName: 'Ada' }),
    await seedPerson(w.db, w.org, { displayName: 'Bo' }),
  ];
  for (const person of people) {
    await admin.call('put', `/courses/${course}/enrolments/${person}`);
  }
  await admin.call('put', `/courses/${course}/enrolments/${people[0]}`);
  await admin.call('delete', `/courses/${course}/enrolments/${people[0]}`);

  const [ada, bo] = [await recordsAbout(people[0]), await recordsAbout(people[1])];

  expect(ada.map(({ action }) => action)).toEqual(['enrolment.removed', 'enrolment.added']);
  expect(bo.map(({ action }) => action)).toEqual(['enrolment.added']);
  expect(bo[0]).toMatchObject({
    actor: { id: admin.id },
    subject: { id: people[1], name: 'Bo' },
    details: { courseId: course },
  });
  expect(bo[0].requestId).not.toBeNull();
});

it('gives an auditor the name of the course, and nothing more of it', async () => {
  const more = { title: 'Fire safety', description: 'Only for the site team', published: false };
  const id = await seedCourse(w.db, w.org, more);
  const person = await seedPerson(w.db, w.org);
  await admin.call('put', `/courses/${id}/enrolments/${person}`);

  expect((await auditor.call('get', `/courses/${id}`)).status).toBe(403);
  const page = await auditor.call('get', `/audit-events?subjectType=person&subjectId=${person}`);
  const [record] = (page.body as { items: Record<string, unknown>[] }).items;
  expect(record.within).toEqual({ type: 'course', id, name: 'Fire safety', status: 'active' });
  expect(JSON.stringify(page.body)).not.toContain('site team');
});

it('keeps no record when the person could not be enrolled', async () => {
  const gone = { status: 'deactivated', deactivatedAt: new Date() } as const;
  const person = await seedPerson(w.db, w.org, gone);
  const course = await seedCourse(w.db, w.org);
  expect((await admin.call('put', `/courses/${course}/enrolments/${person}`)).status).toBe(409);
  expect(await recordsAbout(person)).toEqual([]);
});
