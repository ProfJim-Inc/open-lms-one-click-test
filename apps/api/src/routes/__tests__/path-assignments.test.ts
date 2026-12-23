import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  Assignment,
  AssignmentSaved,
  AssignmentsPage,
  MyPathDetail,
  MyPaths,
} from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedOrganisation, seedPerson, seedUnit } from '@open-lms/db/testing';
import { errorOf, NO_DUE, pathCalls, toPerson, UNKNOWN } from '../../__tests__/learning-paths.js';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

let w: World;
let admin: Actor;
let to: ReturnType<typeof pathCalls>;

beforeAll(async () => {
  w = await openWorld();
  admin = await w.actor(['admin']);
  to = pathCalls(w, admin);
});

afterAll(async () => {
  await w.close();
});

const at = (when: string) => ({ kind: 'fixed', at: when });
const assignments = (pathId: string, rest = '') => `/learning-paths/${pathId}/assignments${rest}`;
const mineOf = async (person: Actor) =>
  MyPaths.parse((await person.call('get', '/me/learning-paths')).body).items;

describe('giving a learning path', () => {
  it('to a unit puts its people on the path and in its courses at once', async () => {
    const unit = await seedUnit(w.db, w.org);
    const learner = await w.actor();
    await w.db
      .insert(schema.orgUnitMembers)
      .values({ organisationId: w.org, orgUnitId: unit, userId: learner.id });
    const path = await to.path([await to.course('Safety')]);

    const res = await to.assign(path, { kind: 'unit', orgUnitId: unit, includeDescendants: true });

    expect(res.status).toBe(201);
    expect(AssignmentSaved.parse(res.body)).toMatchObject({
      pathId: path,
      created: true,
      due: NO_DUE,
      target: { kind: 'unit', orgUnitId: unit },
    });
    expect((await mineOf(learner)).map((mine) => mine.id)).toEqual([path]);
    expect((await learner.call('get', '/me/courses')).body.items).toHaveLength(1);
  });

  it('keeps the same instant whatever offset the due date came with', async () => {
    const learner = await w.actor();
    const path = await to.path([await to.course('Safety')]);

    const res = await to.assign(path, toPerson(learner.id), at('2099-03-31T23:59:59+05:30'));

    expect(AssignmentSaved.parse(res.body).due).toEqual(at('2099-03-31T18:29:59.000Z'));
    expect((await mineOf(learner))[0].dueAt).toBe('2099-03-31T18:29:59.000Z');
  });

  it('answers 200 for the same again, and 409 naming the one to change for another date', async () => {
    const target = toPerson((await w.actor()).id);
    const path = await to.path();
    const first = AssignmentSaved.parse((await to.assign(path, target)).body);

    const again = await to.assign(path, target);
    const other = await to.assign(path, target, { kind: 'relative', days: 30 });

    expect(again.status).toBe(200);
    expect(AssignmentSaved.parse(again.body)).toEqual({ ...first, created: false });
    expect([other.status, errorOf(other).code]).toEqual([409, 'conflict']);
    expect(errorOf(other).message).toContain(first.id);
  });

  it('refuses a due date that has passed, naming the field', async () => {
    const res = await to.assign(
      await to.path(),
      toPerson((await w.actor()).id),
      at('2020-01-01T00:00:00Z'),
    );
    expect([res.status, errorOf(res).code]).toEqual([400, 'validation_failed']);
    expect(errorOf(res).details?.map((detail) => detail.path)).toEqual(['body.due.at']);
  });

  it('takes any offset, also one the database does not know', async () => {
    const target = toPerson((await w.actor()).id);
    const res = await to.assign(await to.path(), target, at('2099-01-01T00:00:00+16:00'));
    expect(res.status).toBe(201);
    expect(AssignmentSaved.parse(res.body).due).toEqual(at('2098-12-31T08:00:00.000Z'));
  });

  it('refuses a deactivated person', async () => {
    const gone = await seedPerson(w.db, w.org, {
      status: 'deactivated',
      deactivatedAt: new Date(),
    });
    const res = await to.assign(await to.path(), toPerson(gone));
    expect([res.status, errorOf(res).code]).toEqual([409, 'conflict']);
  });

  it('answers 404 for a path, person, group or unit that is not there or is not ours', async () => {
    const path = await to.path();
    const theirs = await w.actor([], w.otherOrg);
    const theirUnit = await seedUnit(w.db, await seedOrganisation(w.db));
    for (const res of [
      await to.assign(UNKNOWN, toPerson((await w.actor()).id)),
      await to.assign(path, toPerson(theirs.id)),
      await to.assign(path, { kind: 'group', groupId: UNKNOWN }),
      await to.assign(path, { kind: 'unit', orgUnitId: theirUnit, includeDescendants: false }),
    ]) {
      expect([res.status, errorOf(res).code]).toEqual([404, 'not_found']);
    }
  });
});

describe('an assignment', () => {
  it('is listed newest first, page by page', async () => {
    const path = await to.path();
    const people = [await w.actor(), await w.actor(), await w.actor()];
    for (const person of people) {
      await to.give(path, toPerson(person.id));
    }
    const first = AssignmentsPage.parse(
      (await admin.call('get', assignments(path, '?limit=2'))).body,
    );
    const second = AssignmentsPage.parse(
      (await admin.call('get', assignments(path, `?limit=2&cursor=${first.nextCursor}`))).body,
    );

    expect(second.nextCursor).toBeNull();
    expect([...first.items, ...second.items].map((item) => item.target)).toMatchObject(
      people.map((person) => toPerson(person.id)).reverse(),
    );
  });

  it('gets a new due date, which its people see', async () => {
    const learner = await w.actor();
    const path = await to.path([await to.course('Safety')]);
    const id = await to.give(path, toPerson(learner.id));

    const changed = await admin.call('patch', assignments(path, `/${id}`), {
      due: at('2099-01-01T00:00:00Z'),
    });
    const passed = await admin.call('patch', assignments(path, `/${id}`), {
      due: at('2020-01-01T00:00:00Z'),
    });

    expect(changed.status).toBe(200);
    expect(Assignment.parse(changed.body).due).toEqual(at('2099-01-01T00:00:00.000Z'));
    expect(passed.status).toBe(400);
    expect((await mineOf(learner))[0].dueAt).toBe('2099-01-01T00:00:00.000Z');
  });

  it('takes the path away with it, and what was completed counts when it is given again', async () => {
    const learner = await w.actor();
    const course = await to.course('Safety');
    const path = await to.path([course]);
    const id = await to.give(path, toPerson(learner.id));
    await to.complete(learner.id, course);

    expect((await admin.call('delete', assignments(path, `/${id}`))).status).toBe(204);
    expect(await mineOf(learner)).toEqual([]);
    await to.give(path, toPerson(learner.id));

    const again = await learner.call('get', `/me/learning-paths/${path}`);
    expect(MyPathDetail.parse(again.body)).toMatchObject({ completedCourses: 1, totalCourses: 1 });
  });

  it('is found only under its own path and organisation', async () => {
    const path = await to.path();
    const id = await to.give(path, toPerson((await w.actor()).id));
    const elsewhere = assignments(await to.path(), `/${id}`);
    const other = await w.actor(['admin'], w.otherOrg);
    for (const res of [
      await admin.call('patch', elsewhere, { due: NO_DUE }),
      await admin.call('delete', elsewhere),
      await other.call('delete', assignments(path, `/${id}`)),
      await other.call('patch', assignments(path, `/${id}`), { due: NO_DUE }),
      await other.call('get', assignments(path)),
    ]) {
      expect([res.status, errorOf(res).code]).toEqual([404, 'not_found']);
    }
    const kept = AssignmentsPage.parse((await admin.call('get', assignments(path))).body);
    expect(kept.items.map((item) => item.id)).toEqual([id]);
  });
});

it('logs each change by its ids only, and nothing when nothing changed', async () => {
  const learner = toPerson((await w.actor()).id);
  const path = await to.path([], 'Private title');
  const before = w.logLines().length;
  const given = await to.give(path, learner);
  await to.assign(path, learner);
  await admin.call('patch', assignments(path, `/${given}`), { due: { kind: 'relative', days: 9 } });
  await admin.call('delete', assignments(path, `/${given}`));
  await admin.call('delete', assignments(path, `/${given}`));
  await admin.call('put', `/learning-paths/${path}/courses`, { courseIds: [] });

  const lines = w.logLines().slice(before);
  const said = lines.filter((line) => String(line.msg).startsWith('learning path'));
  expect(said).toMatchObject([
    { msg: 'learning path assigned', pathId: path, assignmentId: given },
    { msg: 'learning path due date changed', pathId: path, assignmentId: given },
    { msg: 'learning path unassigned', pathId: path, assignmentId: given },
    { msg: 'learning path courses changed', pathId: path },
  ]);
  expect(JSON.stringify(said)).not.toContain('Private title');
});
