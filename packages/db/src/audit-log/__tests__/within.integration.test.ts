import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { pageOf, seedEvent } from '../../__tests__/audit-log.js';
import { seedCourse } from '../../__tests__/course-seeds.js';
import { openCountingDb, seedGroup, type CountingDb } from '../../__tests__/groups.js';
import { seedOrganisation } from '../../__tests__/test-db.js';
import { courses } from '../../schema.js';

let t: CountingDb;
let org: string;

beforeAll(async () => {
  t = await openCountingDb();
});
afterAll(() => t.close());
beforeEach(async () => {
  org = await seedOrganisation(t.db);
});

const enrolled = (courseId: string, action = 'enrolment.added') =>
  seedEvent(t.db, org, { action, details: { courseId } });
const placesOf = async () => (await pageOf(t.db, org)).events.map(({ within }) => within);

it('names the course a person was enrolled in, as it is called today', async () => {
  const id = await seedCourse(t.db, org, { title: 'Fire drill' });
  await enrolled(id);
  await t.db.update(courses).set({ title: 'Fire safety' }).where(eq(courses.id, id));
  expect(await placesOf()).toEqual([{ type: 'course', id, name: 'Fire safety', status: 'active' }]);
});

it('names the group a person was put in', async () => {
  const id = await seedGroup(t.db, org, { name: 'Wardens' });
  await seedEvent(t.db, org, { action: 'group.person_added', details: { groupId: id } });
  expect(await placesOf()).toEqual([{ type: 'group', id, name: 'Wardens', status: 'active' }]);
});

it('names a deleted course as its deletion kept it, and has no name for an older deletion', async () => {
  const [kept, older] = [crypto.randomUUID(), crypto.randomUUID()];
  await enrolled(kept, 'enrolment.removed');
  await enrolled(older);
  const details = { name: 'Fire safety' };
  const about = { action: 'course.deleted', targetType: 'course' };
  await seedEvent(t.db, org, { ...about, targetId: kept, details });
  await seedEvent(t.db, org, { ...about, targetId: older });
  const places = (await placesOf()).filter((place) => place !== undefined);
  expect(places).toHaveLength(2);
  const gone = { type: 'course', status: 'deleted' };
  expect(places).toContainEqual({ ...gone, id: kept, name: 'Fire safety' });
  expect(places).toContainEqual({ ...gone, id: older, name: null });
});

it('takes no name from another organisation, and says nothing for other records', async () => {
  await enrolled(await seedCourse(t.db, await seedOrganisation(t.db), { title: 'Not yours' }));
  await seedEvent(t.db, org);
  const { events } = await pageOf(t.db, org);
  expect(JSON.stringify(events)).not.toContain('Not yours');
  expect(events.filter((event) => 'within' in event)).toHaveLength(1);
});

it('looks all courses of a page up at once, however many records there are', async () => {
  const statementsFor = async () => {
    t.reset();
    await pageOf(t.db, org);
    return t.statements().length;
  };
  await enrolled(await seedCourse(t.db, org));
  await enrolled(crypto.randomUUID());
  const few = await statementsFor();
  for (let i = 0; i < 10; i += 1) {
    await enrolled(await seedCourse(t.db, org));
    await enrolled(crypto.randomUUID());
  }
  expect(await statementsFor()).toBe(few);
});
