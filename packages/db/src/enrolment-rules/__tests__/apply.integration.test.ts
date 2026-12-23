import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedCourse, unnamed } from '../../__tests__/course-seeds.js';
import {
  applyAll,
  dropRule,
  enrolmentOf,
  joinGroup,
  joinUnit,
  leaveGroup,
  leaveUnit,
  moveUnit,
  rowPlaces,
  rulesVersion,
  seedRule,
  setStatus,
  standing,
  withoutTriggers,
  withStatus,
} from '../../__tests__/enrolment-rules.js';
import { seedGroup, seedManyMembers } from '../../__tests__/groups.js';
import {
  openTestDb,
  seedOrganisation,
  seedPerson,
  seedUnit,
  type OpenTestDb,
} from '../../__tests__/test-db.js';
import { deleteCourse, enrol, setPublished } from '../../courses/index.js';
import * as schema from '../../schema.js';

const { attempts, courses, enrolments, organisations, orgUnits, users } = schema;

let t: OpenTestDb;
let org: string;
let course: string;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

// A new organisation each time, so a rule on "everyone" in one test enrols nobody of another.
beforeEach(async () => {
  org = await seedOrganisation(t.db);
  course = await seedCourse(t.db, org);
});

const person = (
  { status }: { status: 'invited' | 'active' | 'deactivated' } = { status: 'active' },
) => seedPerson(t.db, org, withStatus(status));

const member = async (groupId: string, source?: string) => {
  const userId = await person();
  await joinGroup(t.db, { organisationId: org, userId }, groupId, source);
  return userId;
};

const inUnit = async (orgUnitId: string) => {
  const userId = await person();
  await joinUnit(t.db, { organisationId: org, userId }, orgUnitId);
  return userId;
};

const sorted = (...ids: string[]) => [...ids].sort();
const NOTHING = { enrolled: 0, restored: 0, removed: 0 };

describe('a group rule', () => {
  it('enrols everyone in the group when it is created, and nobody else', async () => {
    const group = await seedGroup(t.db, org);
    const first = await member(group);
    const second = await member(group);
    await person();

    await seedRule(t.db, org, course, { kind: 'group', groupId: group });

    expect(await standing(t.db, course)).toEqual(sorted(first, second));
    expect((await enrolmentOf(t.db, first, course)).byHand).toBe(false);
  });

  it('enrols a person once, however many writers put them in the group', async () => {
    const group = await seedGroup(t.db, org);
    const both = await member(group);
    await joinGroup(t.db, { organisationId: org, userId: both }, group, 'directory');

    await seedRule(t.db, org, course, { kind: 'group', groupId: group });

    expect(await standing(t.db, course)).toEqual([both]);
  });

  it('enrols an invited member and leaves out a deactivated one', async () => {
    const group = await seedGroup(t.db, org);
    const invited = await person({ status: 'invited' });
    const gone = await person({ status: 'deactivated' });
    await joinGroup(t.db, { organisationId: org, userId: invited }, group);
    await joinGroup(t.db, { organisationId: org, userId: gone }, group);

    await seedRule(t.db, org, course, { kind: 'group', groupId: group });

    expect(await standing(t.db, course)).toEqual([invited]);
  });

  it('enrols a person who joins the group later', async () => {
    const group = await seedGroup(t.db, org);
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });

    const late = await member(group);

    expect(await standing(t.db, course)).toEqual([late]);
  });

  it('takes the course from a person who leaves, and keeps the row', async () => {
    const group = await seedGroup(t.db, org);
    const leaver = await member(group);
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });

    await leaveGroup(t.db, leaver, group);

    expect(await standing(t.db, course)).toEqual([]);
    expect((await enrolmentOf(t.db, leaver, course)).removedAt).toBeInstanceOf(Date);
  });

  it('keeps a person whom one of two writers takes out of the group', async () => {
    const group = await seedGroup(t.db, org);
    const both = await member(group);
    await joinGroup(t.db, { organisationId: org, userId: both }, group, 'directory');
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });

    await leaveGroup(t.db, both, group, 'directory');

    expect(await standing(t.db, course)).toEqual([both]);
  });

  it('enrols a few thousand people in one go', async () => {
    const group = await seedGroup(t.db, org);
    await seedManyMembers(t.db, org, group, 3000);

    await seedRule(t.db, org, course, { kind: 'group', groupId: group });

    expect(await standing(t.db, course)).toHaveLength(3000);
  });
});

describe('a unit rule', () => {
  let top: string;
  let middle: string;
  let leaf: string;

  beforeEach(async () => {
    top = await seedUnit(t.db, org, { kind: 'division' });
    middle = await seedUnit(t.db, org, { parentId: top, kind: 'division' });
    leaf = await seedUnit(t.db, org, { parentId: middle });
  });

  it('without the units below, enrols only the people placed in the unit itself', async () => {
    const direct = await inUnit(top);
    await inUnit(middle);

    await seedRule(t.db, org, course, { kind: 'unit', orgUnitId: top });

    expect(await standing(t.db, course)).toEqual([direct]);
  });

  it('with the units below, enrols the people of every unit under it', async () => {
    const people = [await inUnit(top), await inUnit(middle), await inUnit(leaf)];
    await inUnit(await seedUnit(t.db, org));

    await seedRule(t.db, org, course, { kind: 'unit', orgUnitId: top, includeDescendants: true });

    expect(await standing(t.db, course)).toEqual(sorted(...people));
  });

  it('enrols a person once when they sit in two units under it', async () => {
    const twice = await inUnit(middle);
    await joinUnit(t.db, { organisationId: org, userId: twice }, leaf);

    await seedRule(t.db, org, course, { kind: 'unit', orgUnitId: top, includeDescendants: true });

    expect(await standing(t.db, course)).toEqual([twice]);
  });

  it('follows a person into and out of a unit below', async () => {
    await seedRule(t.db, org, course, { kind: 'unit', orgUnitId: top, includeDescendants: true });

    const placed = await inUnit(leaf);
    expect(await standing(t.db, course)).toEqual([placed]);

    await leaveUnit(t.db, placed, leaf);
    expect(await standing(t.db, course)).toEqual([]);
  });

  it('keeps a person who leaves one unit under it and stays in another', async () => {
    const twice = await inUnit(middle);
    await joinUnit(t.db, { organisationId: org, userId: twice }, leaf);
    await seedRule(t.db, org, course, { kind: 'unit', orgUnitId: top, includeDescendants: true });

    await leaveUnit(t.db, twice, leaf);

    expect(await standing(t.db, course)).toEqual([twice]);
  });

  it('enrols the people of a unit that is moved under it, and of the units below that one', async () => {
    const elsewhere = await seedUnit(t.db, org, { kind: 'division' });
    const below = await seedUnit(t.db, org, { parentId: elsewhere });
    const people = [await inUnit(elsewhere), await inUnit(below)];
    await seedRule(t.db, org, course, { kind: 'unit', orgUnitId: top, includeDescendants: true });
    expect(await standing(t.db, course)).toEqual([]);

    await moveUnit(t.db, elsewhere, top);

    expect(await standing(t.db, course)).toEqual(sorted(...people));
  });

  it('takes the course from the people of a unit that is moved away', async () => {
    const stays = await inUnit(top);
    const moves = await inUnit(leaf);
    await seedRule(t.db, org, course, { kind: 'unit', orgUnitId: top, includeDescendants: true });

    await moveUnit(t.db, middle, null);

    expect(await standing(t.db, course)).toEqual([stays]);
    expect((await enrolmentOf(t.db, moves, course)).removedAt).toBeInstanceOf(Date);
  });

  it('does not let a move change a rule on the moved unit alone', async () => {
    const placed = await inUnit(middle);
    await seedRule(t.db, org, course, { kind: 'unit', orgUnitId: middle });

    await moveUnit(t.db, middle, null);

    expect(await standing(t.db, course)).toEqual([placed]);
  });

  it('takes the course from the people of a unit that is deleted with them in it', async () => {
    const alone = await seedUnit(t.db, org);
    const placed = await inUnit(alone);
    await seedRule(t.db, org, course, { kind: 'unit', orgUnitId: alone });

    await t.db.delete(orgUnits).where(eq(orgUnits.id, alone));

    expect(await standing(t.db, course)).toEqual([]);
    expect((await enrolmentOf(t.db, placed, course)).removedAt).toBeInstanceOf(Date);
  });
});

describe('an organisation rule', () => {
  it('enrols every person who is not deactivated, in or out of any unit or group', async () => {
    const people = [await person(), await person({ status: 'invited' })];
    await person({ status: 'deactivated' });

    await seedRule(t.db, org, course, { kind: 'organisation' });

    expect(await standing(t.db, course)).toEqual(sorted(...people));
  });

  it('enrols a person who is added later', async () => {
    await seedRule(t.db, org, course, { kind: 'organisation' });

    const late = await person({ status: 'invited' });

    expect(await standing(t.db, course)).toEqual([late]);
  });

  it('enrols nobody of another organisation', async () => {
    await seedRule(t.db, org, course, { kind: 'organisation' });
    const other = await seedOrganisation(t.db);

    const theirs = await seedPerson(t.db, other, { status: 'active' });

    expect(await standing(t.db, course)).toEqual([]);
    expect(await enrolmentOf(t.db, theirs, course)).toBeUndefined();
  });
});

describe('why an enrolment stands', () => {
  let group: string;
  let other: string;

  beforeEach(async () => {
    group = await seedGroup(t.db, org);
    other = await seedGroup(t.db, org);
  });

  it('keeps a person enrolled by hand when the rule that also covered them stops to', async () => {
    const both = await member(group);
    await enrol(t.db, { organisationId: org, courseId: course, userId: both });
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });

    await leaveGroup(t.db, both, group);

    expect(await standing(t.db, course)).toEqual([both]);
    expect((await enrolmentOf(t.db, both, course)).byHand).toBe(true);
  });

  it('keeps a person two rules cover when one of them stops to', async () => {
    const both = await member(group);
    await joinGroup(t.db, { organisationId: org, userId: both }, other);
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });
    await seedRule(t.db, org, course, { kind: 'group', groupId: other });

    await leaveGroup(t.db, both, group);
    expect(await standing(t.db, course)).toEqual([both]);

    await leaveGroup(t.db, both, other);
    expect(await standing(t.db, course)).toEqual([]);
  });

  it('leaves a hand enrolment alone when a rule comes and goes', async () => {
    const byHand = await person();
    await enrol(t.db, { organisationId: org, courseId: course, userId: byHand });
    const before = await enrolmentOf(t.db, byHand, course);

    const rule = await seedRule(t.db, org, course, { kind: 'organisation' });
    await dropRule(t.db, rule);

    expect(await enrolmentOf(t.db, byHand, course)).toEqual(before);
  });

  it('takes the course from those only the deleted rule covered', async () => {
    const onlyThis = await member(group);
    const alsoOther = await member(group);
    await joinGroup(t.db, { organisationId: org, userId: alsoOther }, other);
    const rule = await seedRule(t.db, org, course, { kind: 'group', groupId: group });
    await seedRule(t.db, org, course, { kind: 'group', groupId: other });

    await dropRule(t.db, rule);

    expect(await standing(t.db, course)).toEqual([alsoOther]);
    expect((await enrolmentOf(t.db, onlyThis, course)).removedAt).toBeInstanceOf(Date);
  });

  it('touches no other course', async () => {
    const elsewhere = await seedCourse(t.db, org);
    const both = await member(group);
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });
    const rule = await seedRule(t.db, org, elsewhere, { kind: 'group', groupId: group });

    await dropRule(t.db, rule);

    expect(await standing(t.db, course)).toEqual([both]);
    expect(await standing(t.db, elsewhere)).toEqual([]);
  });
});

describe('what was done stays', () => {
  it('keeps the attempt and the completion when the rule stops covering a person', async () => {
    const group = await seedGroup(t.db, org);
    const learner = await member(group);
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });
    const { id } = await enrolmentOf(t.db, learner, course);
    const completedAt = new Date('2026-01-02T03:04:05Z');
    await t.db.update(enrolments).set({ completedAt }).where(eq(enrolments.id, id));
    await t.db.insert(attempts).values({ organisationId: org, enrolmentId: id, progress: 1 });

    await leaveGroup(t.db, learner, group);

    const after = await enrolmentOf(t.db, learner, course);
    expect(after).toMatchObject({ id, completedAt });
    expect(after.removedAt).toBeInstanceOf(Date);
    expect(await t.db.select().from(attempts).where(eq(attempts.enrolmentId, id))).toHaveLength(1);
  });

  it('gives back the same enrolment, with its attempt, when the person is covered again', async () => {
    const group = await seedGroup(t.db, org);
    const learner = await member(group);
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });
    const { id } = await enrolmentOf(t.db, learner, course);
    await t.db.insert(attempts).values({ organisationId: org, enrolmentId: id, progress: 0.4 });
    await leaveGroup(t.db, learner, group);

    await joinGroup(t.db, { organisationId: org, userId: learner }, group);

    expect(await enrolmentOf(t.db, learner, course)).toMatchObject({ id, removedAt: null });
    const [attempt] = await t.db.select().from(attempts).where(eq(attempts.enrolmentId, id));
    expect(attempt.progress).toBe(0.4);
  });

  it('marks what it removes as by hand, so that a writer who brings it back keeps it', async () => {
    const group = await seedGroup(t.db, org);
    const left = await member(group);
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });
    await leaveGroup(t.db, left, group);
    expect(await enrolmentOf(t.db, left, course)).toMatchObject({ byHand: true });

    await t.db.update(enrolments).set({ removedAt: null }).where(eq(enrolments.userId, left));

    expect(await applyAll(t.db, org)).toEqual(NOTHING);
    expect(await standing(t.db, course)).toEqual([left]);
  });

  it('brings back, as made by a rule, an enrolment that was removed by hand', async () => {
    const group = await seedGroup(t.db, org);
    const learner = await person();
    await enrol(t.db, { organisationId: org, courseId: course, userId: learner });
    const { id } = await enrolmentOf(t.db, learner, course);
    await t.db.update(enrolments).set({ removedAt: new Date() }).where(eq(enrolments.id, id));
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });

    await joinGroup(t.db, { organisationId: org, userId: learner }, group);
    expect(await enrolmentOf(t.db, learner, course)).toMatchObject({
      id,
      removedAt: null,
      byHand: false,
    });

    await leaveGroup(t.db, learner, group);
    expect(await standing(t.db, course)).toEqual([]);
  });
});

describe('a deactivated person', () => {
  let group: string;

  beforeEach(async () => {
    group = await seedGroup(t.db, org);
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });
  });

  it('keeps their enrolments when they are deactivated', async () => {
    const learner = await member(group);
    const before = await rowPlaces(t.db, org);

    await setStatus(t.db, learner, 'deactivated');

    expect(await standing(t.db, course)).toEqual([learner]);
    expect(await rowPlaces(t.db, org)).toEqual(before);
  });

  it('still loses a course no rule covers them for any more', async () => {
    const learner = await member(group);
    await setStatus(t.db, learner, 'deactivated');

    await leaveGroup(t.db, learner, group);

    expect(await standing(t.db, course)).toEqual([]);
  });

  it('is not enrolled on joining a group, and is when they are reactivated', async () => {
    const learner = await person({ status: 'deactivated' });
    await joinGroup(t.db, { organisationId: org, userId: learner }, group);
    expect(await standing(t.db, course)).toEqual([]);

    await setStatus(t.db, learner, 'active');

    expect(await standing(t.db, course)).toEqual([learner]);
  });

  it('does not get back, while deactivated, an enrolment that was removed', async () => {
    const learner = await member(group);
    await leaveGroup(t.db, learner, group);
    await setStatus(t.db, learner, 'deactivated');

    await joinGroup(t.db, { organisationId: org, userId: learner }, group);
    expect(await standing(t.db, course)).toEqual([]);

    await setStatus(t.db, learner, 'invited');
    expect(await standing(t.db, course)).toEqual([learner]);
  });
});

describe('a course', () => {
  it('that is not published gets its people all the same, and keeps them when unpublished', async () => {
    const draft = await seedCourse(t.db, org, { published: false });
    const group = await seedGroup(t.db, org);
    const learner = await member(group);

    await seedRule(t.db, org, draft, { kind: 'group', groupId: group });
    expect(await standing(t.db, draft)).toEqual([learner]);

    await setPublished(t.db, unnamed(org), draft, true);
    await setPublished(t.db, unnamed(org), draft, false);
    expect(await standing(t.db, draft)).toEqual([learner]);
  });

  it('with a rule that enrolled nobody can still be deleted, and its rule goes with it', async () => {
    const group = await seedGroup(t.db, org);
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });

    expect(await deleteCourse(t.db, unnamed(org), course)).toBe('deleted');
  });

  it('whose rule enrolled someone cannot be deleted', async () => {
    const group = await seedGroup(t.db, org);
    await member(group);
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });

    expect(await deleteCourse(t.db, unnamed(org), course)).toBe('has_enrolments');
  });
});

describe('deleting what rules read', () => {
  async function everything() {
    const group = await seedGroup(t.db, org);
    const top = await seedUnit(t.db, org, { kind: 'division' });
    const leaf = await seedUnit(t.db, org, { parentId: top });
    const people = [await member(group), await inUnit(leaf), await person()];
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });
    await seedRule(t.db, org, course, { kind: 'unit', orgUnitId: top, includeDescendants: true });
    await seedRule(t.db, org, await seedCourse(t.db, org), { kind: 'organisation' });
    return { group, people };
  }

  it('lets an organisation with rules, groups, units and enrolments be deleted', async () => {
    await everything();

    await t.db.delete(organisations).where(eq(organisations.id, org));

    expect(await t.db.select().from(enrolments).where(eq(enrolments.organisationId, org))).toEqual(
      [],
    );
  });

  it('lets a person enrolled by rules be deleted', async () => {
    const { people } = await everything();

    for (const id of people) {
      await t.db.delete(users).where(eq(users.id, id));
    }

    expect(await t.db.select().from(enrolments).where(eq(enrolments.organisationId, org))).toEqual(
      [],
    );
  });
});

describe('applying the rules again', () => {
  let group: string;

  beforeEach(async () => {
    group = await seedGroup(t.db, org);
    await seedRule(t.db, org, course, { kind: 'group', groupId: group });
  });

  it('finds nothing to do and rewrites no row when nothing was missed', async () => {
    await member(group);
    const left = await member(group);
    await leaveGroup(t.db, left, group);
    await enrol(t.db, { organisationId: org, courseId: course, userId: await person() });
    const before = await rowPlaces(t.db, org);

    expect(await applyAll(t.db, org)).toEqual(NOTHING);
    expect(await applyAll(t.db, org)).toEqual(NOTHING);
    expect(await rowPlaces(t.db, org)).toEqual(before);
  });

  it('puts right what a write that skipped the triggers left, then finds nothing more', async () => {
    const stays = await member(group);
    const leaves = await member(group);
    const returns = await member(group);
    await leaveGroup(t.db, returns, group);
    const joins = await person();
    await withoutTriggers(t.db, async () => {
      await joinGroup(t.db, { organisationId: org, userId: joins }, group);
      await joinGroup(t.db, { organisationId: org, userId: returns }, group);
      await leaveGroup(t.db, leaves, group);
    });
    expect(await standing(t.db, course)).toEqual(sorted(stays, leaves));

    expect(await applyAll(t.db, org)).toEqual({ enrolled: 1, restored: 1, removed: 1 });

    expect(await standing(t.db, course)).toEqual(sorted(stays, returns, joins));
    expect(await applyAll(t.db, org)).toEqual(NOTHING);
  });

  it('leaves another organisation as it is', async () => {
    const other = await seedOrganisation(t.db);
    const theirCourse = await seedCourse(t.db, other);
    const theirGroup = await seedGroup(t.db, other);
    await seedRule(t.db, other, theirCourse, { kind: 'group', groupId: theirGroup });
    const theirs = await seedPerson(t.db, other, { status: 'active' });
    await withoutTriggers(t.db, () =>
      joinGroup(t.db, { organisationId: other, userId: theirs }, theirGroup),
    );

    await applyAll(t.db, org);

    expect(await standing(t.db, theirCourse)).toEqual([]);
  });
});

describe('the lock of an organisation', () => {
  it.each<[string, () => Promise<void>]>([
    [
      'a rule is created',
      async () => void (await seedRule(t.db, org, course, { kind: 'organisation' })),
    ],
    ['a person joins a group', async () => void (await member(await seedGroup(t.db, org)))],
    ['a person is placed in a unit', async () => void (await inUnit(await seedUnit(t.db, org)))],
    [
      'a unit is moved',
      async () => {
        const top = await seedUnit(t.db, org, { kind: 'division' });
        await moveUnit(t.db, await seedUnit(t.db, org), top);
      },
    ],
    ['a person is added', async () => void (await person())],
  ])('is taken when %s', async (_what, change) => {
    await person();
    const before = await rulesVersion(t.db, org);

    await change();

    expect(await rulesVersion(t.db, org)).toBeGreaterThan(before);
  });

  it('is left alone by a first sign-in and by a deactivation', async () => {
    const invited = await person({ status: 'invited' });
    const leaving = await person();
    const before = await rulesVersion(t.db, org);

    await setStatus(t.db, invited, 'active');
    await setStatus(t.db, leaving, 'deactivated');

    expect(await rulesVersion(t.db, org)).toBe(before);
  });

  it.each<[string, () => Promise<() => Promise<unknown>>]>([
    ['a unit is created', () => Promise.resolve(() => seedUnit(t.db, org))],
    [
      'a unit is renamed',
      async () => {
        const unit = await seedUnit(t.db, org);
        return () => t.db.update(orgUnits).set({ name: 'Renamed' }).where(eq(orgUnits.id, unit));
      },
    ],
    [
      'a person who is not in the group is taken out of it',
      async () => {
        const group = await seedGroup(t.db, org);
        const outsider = await person();
        return () => leaveGroup(t.db, outsider, group);
      },
    ],
    [
      'a course whose rule enrolled nobody is deleted',
      async () => {
        const empty = await seedCourse(t.db, org);
        await seedRule(t.db, org, empty, { kind: 'group', groupId: await seedGroup(t.db, org) });
        return () => t.db.delete(courses).where(eq(courses.id, empty));
      },
    ],
    [
      'a person a rule enrolled is deleted',
      async () => {
        const group = await seedGroup(t.db, org);
        const leaving = await member(group);
        await seedRule(t.db, org, course, { kind: 'group', groupId: group });
        return () => t.db.delete(users).where(eq(users.id, leaving));
      },
    ],
  ])('is left alone when %s', async (_what, given) => {
    const change = await given();
    const before = await rulesVersion(t.db, org);

    await change();

    expect(await rulesVersion(t.db, org)).toBe(before);
  });

  it('is taken when a person is reactivated', async () => {
    const back = await person({ status: 'deactivated' });
    const before = await rulesVersion(t.db, org);

    await setStatus(t.db, back, 'active');

    expect(await rulesVersion(t.db, org)).toBeGreaterThan(before);
  });
});

describe('two courses with a rule each', () => {
  it('are told apart: a person who leaves one group loses that course and keeps the other', async () => {
    const [first, second] = [await seedGroup(t.db, org), await seedGroup(t.db, org)];
    const other = await seedCourse(t.db, org);
    await seedRule(t.db, org, course, { kind: 'group', groupId: first });
    await seedRule(t.db, org, other, { kind: 'group', groupId: second });
    const userId = await member(first);
    await joinGroup(t.db, { organisationId: org, userId }, second);

    await leaveGroup(t.db, userId, first);

    expect(await standing(t.db, course)).toEqual([]);
    expect(await standing(t.db, other)).toEqual([userId]);
  });
});
