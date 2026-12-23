import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CourseProgress, PathLearners } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedPerson, seedUnit } from '@open-lms/db/testing';
import { pathCalls } from '../../__tests__/learning-paths.js';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

const NORTH_EMAIL = 'invited.north@example.test';
const SOUTH_EMAIL = 'invited.south@example.test';

let w: World;
let to: ReturnType<typeof pathCalls>;
let north: string;
let empty: string;
/** Has a name, and is in the north as well. */
let named: string;
let invitedNorth: string;
let invitedSouth: string;
const paths = { course: '', path: '' };

async function onCourse(
  courseId: string,
  orgUnitId: string,
  person: { email: string; displayName?: string },
): Promise<string> {
  const userId = await seedPerson(w.db, w.org, { status: 'invited', ...person });
  await w.db.insert(schema.orgUnitMembers).values({ organisationId: w.org, orgUnitId, userId });
  await w.db.insert(schema.enrolments).values({ organisationId: w.org, userId, courseId });
  return userId;
}

beforeAll(async () => {
  w = await openWorld();
  to = pathCalls(w, await w.actor(['admin']));
  north = await seedUnit(w.db, w.org);
  empty = await seedUnit(w.db, w.org);
  const south = await seedUnit(w.db, w.org);
  const course = await to.course('Safety');
  named = await onCourse(course, north, { email: 'ada@example.test', displayName: 'Ada' });
  invitedNorth = await onCourse(course, north, { email: NORTH_EMAIL });
  invitedSouth = await onCourse(course, south, { email: SOUTH_EMAIL });
  const path = await to.path([course]);
  for (const orgUnitId of [north, south]) {
    await to.give(path, { kind: 'unit', orgUnitId, includeDescendants: true });
  }
  paths.course = `/progress/courses/${course}/learners`;
  paths.path = `/progress/learning-paths/${path}/learners`;
});

afterAll(async () => {
  await w.close();
});

const LISTS = [
  { list: 'course', shape: CourseProgress },
  { list: 'path', shape: PathLearners },
] as const;

describe.each(LISTS)('the email in the list of a $list’s learners', ({ list, shape }) => {
  const read = (caller: Actor) => caller.call('get', paths[list]);
  const emailsOf = (body: unknown) =>
    Object.fromEntries(shape.parse(body).items.map(({ userId, email }) => [userId, email]));

  it.each(['manager', 'auditor', 'admin', 'it_admin'] as const)(
    'is there for the %s only where the name is missing',
    async (role) => {
      const res = await read(await w.actor([role]));

      expect(emailsOf(res.body)).toEqual({
        [named]: null,
        [invitedNorth]: NORTH_EMAIL,
        [invitedSouth]: SOUTH_EMAIL,
      });
    },
  );

  it('is there for a manager over a unit only for the people in it', async () => {
    const res = await read(await to.managerOf(north));

    expect(emailsOf(res.body)).toEqual({ [named]: null, [invitedNorth]: NORTH_EMAIL });
    expect(JSON.stringify(res.body)).not.toContain(SOUTH_EMAIL);
  });

  it('is not told to a manager over a unit with none of the learners', async () => {
    const res = await read(await to.managerOf(empty));

    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain('@');
  });

  it.each([['an author', ['author']] as const, ['a person without a role', []] as const])(
    'is not told to %s, who may not open the list',
    async (_who, roles) => {
      const res = await read(await w.actor([...roles]));

      expect(res.status).toBe(403);
      expect(JSON.stringify(res.body)).not.toContain('@');
    },
  );
});

it('a person’s own list of courses still has no email', async () => {
  const manager = await w.actor(['manager']);
  const res = await manager.call('get', `/progress/people/${invitedNorth}/courses`);

  expect(res.body.items).toHaveLength(1);
  expect(JSON.stringify(res.body)).not.toContain('@');
});
